// Jarvis : le micro, l'île sous l'encoche et la lueur. Toute la logique est dans public/ et les .mjs, pour ne jamais avoir à redemander l'accès au micro.
import AppKit
import WebKit
import Speech
import AVFoundation
import Carbon.HIToolbox
import ServiceManagement
import IOKit.hid
let env = ProcessInfo.processInfo.environment, port = env["JARVIS_PORT"] ?? "4779", essai = env["JARVIS_PORT"] != nil
/// Essais seulement (JARVIS_JOURNAL) : rien n'est écrit en usage normal.
let journal = env["JARVIS_JOURNAL"] != nil, depart = Date()
func note(_ t: @autoclosure () -> String) { if journal { fputs(String(format: "%.2f ", Date().timeIntervalSince(depart)) + t() + "\n", stderr) } }
/// macOS finit par accrocher une fenêtre masquée puis réaffichée à un seul bureau : on lui redit « tous les bureaux » à chaque fois.
func montre(_ w: NSWindow) { w.collectionBehavior = []; w.collectionBehavior = [.canJoinAllSpaces, .stationary, .fullScreenAuxiliary, .ignoresCycle]; w.orderFrontRegardless() }
let base = "http://localhost:\(port)", dossier = NSHomeDirectory() + "/Developer/jarvis"

/// J J : deux appuis secs sur J, sans rien taper juste avant. Aucune autre touche n'est lue ni gardée : on note seulement l'heure du dernier appui.
struct DoubleJ {
  var autre = -10.0, premier = -10.0
  mutating func touche(_ code: Int64, seule: Bool, repete: Bool, _ t: Double) -> Bool {
    guard code == 38, seule else { autre = t; premier = -10; return false }; if repete { premier = -10; autre = t; return false }
    if t - premier < 0.4 { premier = -10; autre = t; return true }; premier = t - autre > 0.7 ? t : -10; if premier < 0 { autre = t }; return false
  }
}
/// Écoute sur le Mac. Au repos, seul le volume est mesuré ; la reconnaissance ne démarre que s'il y a une voix, et s'arrête si « Jarvis » n'est pas dit.
final class Oreille {
  let moteur = AVAudioEngine(), file = DispatchQueue(label: "oreille"), reco = SFSpeechRecognizer(locale: Locale(identifier: "fr-FR"))
  var seuil: Float = 0.006, facteur: Float = 3, avant = 0.9, maxVeille = 15.0, pauseMot = 0.4, finie = false, depuisFin = 0.0, envoye: [AVAudioPCMBuffer] = [], essais = 0, voix = 0.0, plancher = 0, niveaux: [Float] = [], auReveil = 0, relit = false, phrase = 0, attendu: Int64 = 0, manuel = false, tout: [AVAudioPCMBuffer] = [], mots = ["Jarvis", "Search Console"], parole: Float = 0.02, gain: Float = 1, recu = Date(), haut: Float = 0
  var demande: SFSpeechAudioBufferRecognitionRequest?, tache: SFSpeechRecognitionTask?, retenue: [(AVAudioPCMBuffer, Double)] = [], bruit: Float = 0.003, forts = 0
  var sourd = false, eveil = false, texte = "", silence = 0.0, duree = 0.0, pause = 0.0, n = 0, dit: (String, Double, Float, Int) -> Void = { _, _, _, _ in }, marche = false, probleme: String?
  func demarre() {
    guard !marche else { return }
    if let f = env["JARVIS_WAV"] { marche = true; return lire(f) }
    let e = moteur.inputNode, f = e.outputFormat(forBus: 0); guard f.sampleRate > 0, f.channelCount > 0 else { probleme = "Aucun micro"; return }
    e.removeTap(onBus: 0); e.installTap(onBus: 0, bufferSize: 2400, format: f) { [weak self] b, quand in guard let s = self else { return }
      if journal { let t = quand.sampleTime, n = Int64(b.frameLength), trou = t - s.attendu; s.attendu = t + n; var h = 0, p: Float = 0; for i in stride(from: 0, to: Int(n), by: 7) { h = h &* 31 &+ Int(b.floatChannelData![0][i].bitPattern); p += abs(b.floatChannelData![0][i]) }
        s.file.async { var h2 = 0; for i in stride(from: 0, to: Int(n), by: 7) { h2 = h2 &* 31 &+ Int(b.floatChannelData![0][i].bitPattern) }; note("son \(n) trou \(trou) \(h == h2 ? "intact" : "ÉCRASÉ") voies \(b.format.channelCount) \(Int(b.format.sampleRate)) niv \(Int(p / Float(n) * 7 * 1e5))") } }
      s.file.async { s.recoit(b) } }
    do { moteur.prepare(); try moteur.start(); marche = true; probleme = nil } catch { probleme = "Micro indisponible"; NSLog("micro : \(error)") }
  }
  func arrete() { moteur.inputNode.removeTap(onBus: 0); moteur.stop(); marche = false; file.async { self.coupe() } }
  func lire(_ chemin: String) { // essais : un fichier à la place du micro
    guard let a = try? AVAudioFile(forReading: URL(fileURLWithPath: chemin)) else { return }
    Thread.detachNewThread { while let b = AVAudioPCMBuffer(pcmFormat: a.processingFormat, frameCapacity: 2400), (try? a.read(into: b)) != nil, b.frameLength > 0 { self.file.async { self.recoit(b) }; Thread.sleep(forTimeInterval: Double(b.frameLength) / a.processingFormat.sampleRate) } ; note("fin du fichier") }
  }
  static func volume(_ b: AVAudioPCMBuffer) -> Float { guard let c = b.floatChannelData?[0], b.frameLength > 0 else { return 0 }; var s: Float = 0; for i in 0..<Int(b.frameLength) { s += c[i] * c[i] }; return sqrt(s / Float(b.frameLength)) }
  /// Copie amplifiée, une seule voie : une voix douce ou lointaine arrive au même niveau qu'une voix proche.
  func pousse(_ b: AVAudioPCMBuffer, _ q: SFSpeechAudioBufferRecognitionRequest) {
    guard let f = AVAudioFormat(standardFormatWithSampleRate: b.format.sampleRate, channels: 1), let c = AVAudioPCMBuffer(pcmFormat: f, frameCapacity: b.frameLength), let x = b.floatChannelData?[0], let y = c.floatChannelData?[0] else { return q.append(b) }
    c.frameLength = b.frameLength; for i in 0..<Int(b.frameLength) { y[i] = tanh(x[i] * gain) }; q.append(c)
  }
  var fort: Float { min(20, max(1, 0.1 / max(parole, 0.001))) }
  var niveau: ((Float) -> Void)? // seulement quand la page Écoute des réglages est à l'écran
  func recoit(_ b: AVAudioPCMBuffer) {
    guard let c = b.floatChannelData?[0], b.frameLength > 0 else { return }
    _ = c; let v = Self.volume(b), d = Double(b.frameLength) / b.format.sampleRate
    recu = Date(); if let f = niveau { DispatchQueue.main.async { f(v) } }; if sourd { retenue = []; return }; if pause > 0 { pause -= d }
    if journal { haut = max(haut, v) }
    let fort = v > max(seuil, bruit * facteur); if !fort { bruit += (v - bruit) * 0.05 } else if demande == nil { bruit += (v - bruit) * 0.002 }
    if fort { parole += (v - parole) * 0.05 }
    if relit { silence = fort ? 0 : silence + d; retenue.append((b, d)); return }
    guard let q = demande else {
      retenue.append((b, d)); while retenue.reduce(0, { $0 + $1.1 }) > avant { retenue.removeFirst() }
      forts = fort ? forts + 1 : 0; if forts >= 2, pause <= 0 { return ouvre(suite: eveil) }
      if eveil { silence += d; n += 1; if n % 2 == 0 { let t = texte, z = silence * 1000, p = phrase; DispatchQueue.main.async { self.dit(t, z, v, p) } } }; return // réveillé mais plus personne ne parle : la page referme l'île
    }
    if finie { retenue.append((b, d)); depuisFin += d; forts = fort ? forts + 1 : 0; if !eveil, depuisFin > 0.5, forts >= 2 { tache?.cancel(); return ouvre() } } else { pousse(b, q); envoye.append(b); tout.append(b); niveaux.append(v) }; duree += d; if fort, !finie { voix += d }; silence = fort ? 0 : silence + d; n += 1
    if !eveil, !finie, silence > pauseMot { finie = true; depuisFin = 0; forts = 0; q.endAudio() } // « Jarvis » dit seul : on demande le mot tout de suite, sans attendre la suite
    if essais < 2, voix > 1 || (silence > 0.6 && voix > 0.45) { if !eveil { return rejouer() } else if silence > 0.6 { essais = 2; return relire() } } // la reconnaissance d'Apple se tait parfois sans prévenir
    if !eveil, duree > maxVeille { coupe(); return } // musique, film, discussion : on repart à neuf
    if n % 2 == 0 { let t = texte, z = silence * 1000, p = phrase; DispatchQueue.main.async { self.dit(t, z, v, p) } }
  }
  func ouvre(suite: Bool = false, encore: Bool = false) {
    guard let r = reco, r.isAvailable, r.supportsOnDeviceRecognition else { note("reconnaissance indisponible"); pause = 1; return }
    note("voix : reconnaissance\(suite ? " suite" : "")\(encore ? " 2e essai" : ""), bruit \(bruit) parole \(parole)")
    let q = SFSpeechAudioBufferRecognitionRequest(); q.requiresOnDeviceRecognition = true; q.shouldReportPartialResults = true; q.contextualStrings = mots; q.taskHint = .dictation
    demande = q; if !suite, !encore { texte = ""; phrase += 1 }; voix = 0; if !encore { silence = 0; duree = 0; n = 0; finie = false; essais = 0; plancher = 0; envoye = retenue.map { $0.0 }; niveaux = envoye.map { Self.volume($0) }; retenue = [] }; gain = encore && essais % 2 == 1 ? fort : 1; for b in envoye { pousse(b, q) }; if !encore { tout = suite ? tout + envoye : envoye }; if finie { q.endAudio() }
    if suite { texte = "" }; if !encore { DispatchQueue.main.async { suite ? self.suite() : self.raz() } }
    tache = r.recognitionTask(with: q) { [weak self, weak q] res, err in guard let s = self else { return }; s.file.async { guard let q, s.demande === q, env["JARVIS_MUET"] == nil || s.essais > 0 else { return }; if let t = res?.bestTranscription.formattedString, !t.isEmpty, t.count >= s.plancher { if t != s.texte { s.voix = 0 }; s.texte = t; note("entendu : \(t)") }; if let err { s.echec(err) } } }
  }
  /// La reconnaissance d'Apple tourne en boucle si on garde une tâche en échec : on l'arrête toujours.
  func echec(_ e: Error) {
    let x = e as NSError; note("échec \(x.domain) \(x.code) éveil \(eveil) fini \(finie) texte \(texte.count)"); tache?.cancel(); tache = nil
    if eveil, essais < 2, voix > 0.3 { essais = 2; relire() } else if !eveil, essais < 2, voix > 0.3 || (texte.isEmpty && x.code != 1110) { rejouer() }
    else if eveil { if duree > 1 { ouvre(suite: true) } else { demande = nil; pause = 0.5 } }
    else if texte.isEmpty { coupe(); pause = 0.3 }
  }
  /// Même son, nouvelle tâche. Le texte déjà obtenu reste tant que le nouveau n'est pas au moins aussi long.
  func rejouer() { essais += 1; plancher = texte.count; note("muet : même son, essai \(essais + 1)"); tache?.cancel(); ouvre(encore: true) }
  /// Apple s'arrête souvent net après « Jarvis » : on lui redonne seulement la suite, coupée à plusieurs endroits, et on garde la lecture la plus complète.
  func relire() {
    tache?.cancel(); tache = nil; demande = nil; relit = true; let sons = envoye, nom = phrase, debut = niveaux.firstIndex { $0 > max(seuil, bruit * facteur) } ?? 0
    let a = min(debut + 4, sons.count), b = min(max(a, min(auReveil, debut + 14)), sons.count), creux = a < b ? (a..<b).min { niveaux[$0] < niveaux[$1] }! : a
    var essai: [(Int, Float)] = [(0, 1), (0, fort)]; if !manuel { essai = [(creux, 1), (creux, fort), (0, 1), (min(debut + 6, sons.count), fort), (min(debut + 8, sons.count), 1)] }; var mieux = manuel ? texte : Self.suiteDe(texte)
    func suivant() {
      guard phrase == nom, relit else { return }
      guard !essai.isEmpty else { relit = false; envoye = []; texte = "Jarvis " + mieux; voix = 0; n = 0; note("relecture : \(mieux)")
        // il parlait encore pendant la relecture : ces sons font partie de la phrase
        if retenue.filter({ Self.volume($0.0) > max(seuil, bruit * facteur) }).count >= 3 { let t = texte, z = silence * 1000, p = phrase; DispatchQueue.main.async { self.dit(t, z, 0, p) }; note("suite gardée"); ouvre(suite: true) }; return }
      let (k, g) = essai.removeFirst(), q = SFSpeechAudioBufferRecognitionRequest(); q.requiresOnDeviceRecognition = true; q.shouldReportPartialResults = true; q.taskHint = .dictation; q.contextualStrings = mots
      gain = g; for x in sons.dropFirst(k) { pousse(x, q) }; gain = 1; q.endAudio(); var lu = "", fini = false, tk: SFSpeechRecognitionTask?
      let fin = { [self] in if !fini { fini = true; let m = Self.suiteDe(lu, strict: k == 0 && !manuel); note("lecture \(k)/\(sons.count) gain \(Int(g)) : \(lu)"); if m.split(separator: " ").count > mieux.split(separator: " ").count { mieux = m }; suivant() } }
      tk = reco?.recognitionTask(with: q) { res, err in self.file.async { if let t = res?.bestTranscription.formattedString, !t.isEmpty { lu = t }; if err != nil || res?.isFinal == true { fin() } } }
      file.asyncAfter(deadline: .now() + 1.2) { if !fini { tk?.cancel(); fin() } }
    }
    suivant()
  }
  /// Ce qui suit le nom ; sans le nom, tout le texte, sauf pour une lecture de la phrase entière.
  static func suiteDe(_ t: String, strict: Bool = true) -> String {
    if let x = t.range(of: "jarvis?|jarvice|charvis|gervis", options: [.regularExpression, .caseInsensitive]) { return t[x.upperBound...].trimmingCharacters(in: CharacterSet(charactersIn: " ,.!?")) }
    return strict ? "" : t
  }
  /// Le son de la phrase, pour la relecture par Whisper, qui tourne aussi sur ce Mac. Jamais écrit sur le disque.
  func son(_ fin: @escaping (Data, Int) -> Void) { file.async { [self] in let l = tout + (relit ? retenue.map { $0.0 } : []); tout = []; guard let hz = l.first?.format.sampleRate else { return }
    var d = Data(capacity: l.reduce(0) { $0 + Int($1.frameLength) * 2 }); for b in l { guard let c = b.floatChannelData?[0] else { continue }; var s = [Int16](repeating: 0, count: Int(b.frameLength)); for i in 0..<s.count { s[i] = Int16(max(-1, min(1, c[i])) * 32767) }; s.withUnsafeBytes { d.append(contentsOf: $0) } }; fin(d, Int(hz)) } }
  var raz: () -> Void = {}, suite: () -> Void = {}
  func coupe() { tache?.cancel(); tache = nil; demande?.endAudio(); demande = nil; relit = false; envoye = []; niveaux = []; texte = ""; eveil = false; forts = 0; if !finie { retenue = [] }; finie = false }
  func eveille(_ m: Bool) { file.async { self.manuel = m; if m { self.tache?.cancel(); self.tache = nil; self.demande = nil; self.relit = false; self.finie = false; self.envoye = []; self.niveaux = []; self.retenue = []; self.texte = ""; self.phrase += 1; self.silence = 0; self.auReveil = 0; self.eveil = true; return }; self.auReveil = self.envoye.count; self.eveil = true; if self.demande == nil { self.ouvre() } else if self.finie { self.auReveil = 0; self.tache?.cancel(); self.ouvre(suite: true) } } }
}

final class Web: WKWebView { override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true } }

/// Lueur au bord de l'écran, dessinée par la carte graphique : aucun calcul par image.
final class Lueur {
  let w = NSPanel(contentRect: .zero, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: true), r = CALayer(); var active = true, force: CGFloat = 1; var cache: DispatchWorkItem?, teintes = (Lueur.hex("2f9dff")!, Lueur.hex("a6e4ff")!)
  static func hex(_ s: String) -> NSColor? { guard let n = Int(s.replacingOccurrences(of: "#", with: ""), radix: 16) else { return nil }; return NSColor(red: CGFloat(n >> 16 & 255) / 255, green: CGFloat(n >> 8 & 255) / 255, blue: CGFloat(n & 255) / 255, alpha: 1) }
  init() { w.isOpaque = false; w.backgroundColor = .clear; w.hasShadow = false; w.ignoresMouseEvents = true; w.level = .statusBar; w.collectionBehavior = [.canJoinAllSpaces, .stationary, .fullScreenAuxiliary, .ignoresCycle]; w.isReleasedWhenClosed = false; let v = NSView(); v.wantsLayer = true; w.contentView = v; v.layer!.addSublayer(r); r.opacity = 0 }
  func pose(_ e: NSScreen) {
    w.setFrame(e.frame, display: false); CATransaction.begin(); CATransaction.setDisableActions(true); let b = CGRect(origin: .zero, size: e.frame.size); r.frame = b; r.sublayers?.forEach { $0.removeFromSuperlayer() }
    for (ep, a, c) in [(CGFloat(110), 0.42, teintes.0), (22, 0.6, teintes.1)] {
      for (f, s, t) in [(CGRect(x: 0, y: 0, width: b.width, height: ep), CGPoint(x: 0.5, y: 0), CGPoint(x: 0.5, y: 1)), (CGRect(x: 0, y: b.height - ep, width: b.width, height: ep), CGPoint(x: 0.5, y: 1), CGPoint(x: 0.5, y: 0)), (CGRect(x: 0, y: 0, width: ep, height: b.height), CGPoint(x: 0, y: 0.5), CGPoint(x: 1, y: 0.5)), (CGRect(x: b.width - ep, y: 0, width: ep, height: b.height), CGPoint(x: 1, y: 0.5), CGPoint(x: 0, y: 0.5))] {
        let g = CAGradientLayer(); g.frame = f; g.startPoint = s; g.endPoint = t; g.colors = [1, 0.5, 0.2, 0.05, 0].map { c.withAlphaComponent(min(1, a * force * $0)).cgColor }; g.locations = [0, 0.18, 0.42, 0.72, 1]; r.addSublayer(g) } }
    CATransaction.commit()
  }
  func mode(_ m: String) {
    let calme = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion; cache?.cancel(); let (bas, haut, t): (Float, Float, Double) = !active ? (0, 0, 0) : ["ecoute": (0.6, 1, 0.85), "parle": (0.4, 0.75, 0.42), "pense": (0.16, 0.3, 1)][m] ?? (0, 0, 0)
    let ici = r.presentation()?.opacity ?? r.opacity; r.removeAllAnimations()
    if haut == 0 || calme { r.opacity = 0; let a = CABasicAnimation(keyPath: "opacity"); a.fromValue = ici; a.duration = 0.45; a.timingFunction = CAMediaTimingFunction(name: .easeOut); r.add(a, forKey: "o"); let k = DispatchWorkItem { [w] in w.orderOut(nil) }; cache = k; DispatchQueue.main.asyncAfter(deadline: .now() + 0.5, execute: k); return }
    if !w.isVisible || !w.isOnActiveSpace { montre(w) }; r.opacity = haut; let a = CABasicAnimation(keyPath: "opacity"); a.fromValue = ici; a.toValue = haut; a.duration = 0.35; a.timingFunction = CAMediaTimingFunction(name: .easeOut)
    let p = CABasicAnimation(keyPath: "opacity"); p.fromValue = haut; p.toValue = bas; p.duration = t; p.autoreverses = true; p.repeatCount = .infinity; p.beginTime = CACurrentMediaTime() + 0.35; p.timingFunction = CAMediaTimingFunction(name: .easeInEaseOut); r.add(a, forKey: "a"); r.add(p, forKey: "p")
  }
}

final class App: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKNavigationDelegate, NSMenuDelegate, NSWindowDelegate {
  let oreille = Oreille(), lueur = Lueur(), d = UserDefaults.standard; var ile: NSPanel!, web: Web!, barre: NSStatusItem!, serveur: Process?, zone = NSRect.zero, ouvert = false, ecrans: [Any] = [], quitte = false, conso = "", relie: Bool?, eteint = false, touche: EventHotKeyRef?, dernier = Date.distantPast, jj = DoubleJ(), prise: CFMachPort?, travaux = 0
  var actif: Bool { get { essai || d.object(forKey: "ecoute") as? Bool ?? true } set { if !essai { d.set(newValue, forKey: "ecoute") } } }
  func applicationDidFinishLaunching(_ n: Notification) {
    d.register(defaults: ["ecoute": true, "jj": true]); lancer(); menuPrincipal()
    let login = NSAppleEventManager.shared().currentAppleEvent?.paramDescriptor(forKeyword: AEKeyword(keyAEPropData))?.enumCodeValue == OSType(keyAELaunchedAsLogInItem)
    if env["JARVIS_REGLAGES"] != nil { DispatchQueue.main.asyncAfter(deadline: .now() + 1) { self.reglages() } } else if !login, !essai { DispatchQueue.main.asyncAfter(deadline: .now() + 1) { if NSApp.isActive { self.reglages() } } }
    ile = NSPanel(contentRect: .zero, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false); ile.isOpaque = false; ile.backgroundColor = .clear; ile.hasShadow = false; ile.level = NSWindow.Level(rawValue: NSWindow.Level.statusBar.rawValue + 1); ile.collectionBehavior = [.canJoinAllSpaces, .stationary, .fullScreenAuxiliary, .ignoresCycle]; ile.hidesOnDeactivate = false; ile.ignoresMouseEvents = true; ile.animationBehavior = .none; ile.isReleasedWhenClosed = false; ile.becomesKeyOnlyIfNeeded = true
    let c = WKWebViewConfiguration(); c.mediaTypesRequiringUserActionForPlayback = []; c.userContentController.add(self, name: "jarvis"); c.websiteDataStore = .nonPersistent(); c.preferences.inactiveSchedulingPolicy = .none
    web = Web(frame: .zero, configuration: c); web.setValue(false, forKey: "drawsBackground"); web.navigationDelegate = self; ile.contentView = web; placer(); charger(); ile.alphaValue = 0; montre(ile)
    NotificationCenter.default.addObserver(forName: NSApplication.didChangeScreenParametersNotification, object: nil, queue: .main) { _ in self.placer(); self.charger() }
    NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: oreille.moteur, queue: .main) { _ in self.relance() }
    NSWorkspace.shared.notificationCenter.addObserver(forName: NSWorkspace.didWakeNotification, object: nil, queue: .main) { _ in self.relance() }
    for (n, on) in [(NSWorkspace.screensDidSleepNotification, false), (NSWorkspace.screensDidWakeNotification, true)] { NSWorkspace.shared.notificationCenter.addObserver(forName: n, object: nil, queue: .main) { _ in self.eteint = !on; self.js("sommeil(\(!on))"); if on { self.ecouter() } else { self.js("dehors()"); self.oreille.arrete() } } } // écran éteint : micro coupé, le Mac peut dormir
    Timer.scheduledTimer(withTimeInterval: 5, repeats: true) { _ in if self.prise == nil, !essai { self.ecouteJ() }; let o = self.oreille; if env["JARVIS_WAV"] == nil, o.marche { o.file.async { let a = Date().timeIntervalSince(o.recu); note("niveau max \(o.haut) bruit \(o.bruit) sourd \(o.sourd) occupé \(o.demande != nil)"); o.haut = 0; if a > 4 { o.recu = Date(); note("micro muet, relance"); DispatchQueue.main.async { self.relance() } } } } }.tolerance = 2
    barre = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength); let m = NSMenu(); m.delegate = self; barre.menu = m; icone()
    oreille.dit = { t, s, v, p in self.js("oreille(\(self.texte(t)),\(Int(s)),\(v),\(p))") }; oreille.raz = { self.js("raz()") }; oreille.suite = { self.js("suite()") }
    if essai { if env["JARVIS_WAV"] == nil { return } } else { raccourci(); if !CGPreflightListenEventAccess() { CGRequestListenEventAccess() }; ecouteJ() }
    AVCaptureDevice.requestAccess(for: .audio) { _ in SFSpeechRecognizer.requestAuthorization { _ in DispatchQueue.main.async { self.ecouter() } } }
  }
  var acces: String? { if AVCaptureDevice.authorizationStatus(for: .audio) == .denied { return "Privacy_Microphone" }; let s = SFSpeechRecognizer.authorizationStatus(); return s == .denied || s == .restricted ? "Privacy_SpeechRecognition" : nil }
  func ecouter() { if essai, !pret { return }; if actif, !eteint, acces == nil, AVCaptureDevice.authorizationStatus(for: .audio) == .authorized || env["JARVIS_WAV"] != nil { oreille.demarre() } else { oreille.arrete() }; icone() }
  func relance() { guard oreille.marche || oreille.probleme != nil else { return }; oreille.arrete(); DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { self.ecouter() } }
  func ecouteJ() { // seulement si l’utilisateur l'a autorisé dans Réglages > Surveillance de l'entrée ; les mots de passe restent invisibles pour macOS
    guard prise == nil, CGPreflightListenEventAccess() else { return }
    guard let p = CGEvent.tapCreate(tap: .cgSessionEventTap, place: .tailAppendEventTap, options: .listenOnly, eventsOfInterest: 1 << CGEventType.keyDown.rawValue, callback: { _, type, e, _ in let a = NSApp.delegate as! App
      if type == .tapDisabledByTimeout || type == .tapDisabledByUserInput { if let p = a.prise { CGEvent.tapEnable(tap: p, enable: true) } }
      else if a.jj.touche(e.getIntegerValueField(.keyboardEventKeycode), seule: e.flags.intersection([.maskCommand, .maskControl, .maskAlternate, .maskShift]).isEmpty, repete: e.getIntegerValueField(.keyboardEventAutorepeat) != 0, ProcessInfo.processInfo.systemUptime) { DispatchQueue.main.async { if a.d.bool(forKey: "jj") { a.bascule() } } }
      return Unmanaged.passUnretained(e) }, userInfo: nil) else { return }
    prise = p; CFRunLoopAddSource(CFRunLoopGetMain(), CFMachPortCreateRunLoopSource(nil, p, 0), .commonModes); CGEvent.tapEnable(tap: p, enable: true)
  }
  /// J J : coupe Jarvis et le micro, ou les rallume et écoute tout de suite.
  func bascule() { if actif, oreille.marche { actif = false; js("coupe()"); ecouter() } else { actif = true; parler() } }
  func icone() { let i = NSImage(systemSymbolName: travaux > 0 ? "ellipsis.circle" : oreille.marche ? "waveform" : "waveform.slash", accessibilityDescription: oreille.marche ? "Jarvis écoute son nom" : "Jarvis n’écoute pas"); i?.isTemplate = true; barre.button?.image = i; etatMac() }
  func placer() {
    guard let e = NSScreen.screens.first(where: { $0.safeAreaInsets.top > 0 }) ?? NSScreen.screens.first else { return }; let l: CGFloat = 640, h = min(640, e.frame.height * 0.8)
    let g = e.auxiliaryTopLeftArea?.maxX, dr = e.auxiliaryTopRightArea?.minX, mx = g != nil && dr != nil ? (g! + dr!) / 2 : e.frame.midX; encoche = (g != nil && dr != nil ? dr! - g! : 190, e.safeAreaInsets.top > 0 ? e.safeAreaInsets.top : 0)
    ile.setFrame(NSRect(x: mx - l / 2, y: e.frame.maxY - h, width: l, height: h), display: true); lueur.pose(e)
  }
  var encoche: (CGFloat, CGFloat) = (190, 32), pret = false
  func charger() { web.load(URLRequest(url: URL(string: "\(base)/?n=\(Int(encoche.0))&h=\(Int(encoche.1))")!)) }
  func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { w === self.web ? self.charger() : self.chargerReglages() } }
  func webViewWebContentProcessDidTerminate(_ w: WKWebView) { w === web ? charger() : chargerReglages() }
  func lit() {
    URLSession.shared.dataTask(with: URL(string: base + "/reglages.json")!) { x, _, _ in guard let x, let tous = try? JSONSerialization.jsonObject(with: x) as? [String: Any] else { return }; let r = tous.compactMapValues { ($0 as? NSNumber)?.doubleValue }, tousMots = tous["mots"] as? [String]; if let c = tous["lueur"] as? [String], c.count == 2, let a = Lueur.hex(c[0]), let b = Lueur.hex(c[1]) { let actif = tous["lueurActive"] as? Bool ?? true, f = tous["intensite"] as? Double ?? 1; DispatchQueue.main.async { self.lueur.active = actif; self.lueur.force = f; self.lueur.teintes = (a, b); if let e = self.ile.screen ?? NSScreen.screens.first { self.lueur.pose(e) } } }; let o = self.oreille; o.file.async { o.seuil = Float(r["seuil"] ?? 0.006); o.facteur = Float(r["facteur"] ?? 3); o.avant = r["avant"] ?? 0.9; o.maxVeille = r["maxVeille"] ?? 15; o.pauseMot = r["pauseMot"] ?? 0.4; if let m = tousMots { o.mots = m } } }.resume()
  }
  func webView(_ w: WKWebView, didFinish n: WKNavigation!) {
    if w !== web { etatMac(); if essai, let f = env["JARVIS_PHOTO"], let v = fen?.contentView?.superview { DispatchQueue.main.asyncAfter(deadline: .now() + 2) { // essais : la fenêtre, puis la page, puis la fermeture
      if let r = v.bitmapImageRepForCachingDisplay(in: v.bounds) { v.cacheDisplay(in: v.bounds, to: r); try? r.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: f)) }
      w.takeSnapshot(with: nil) { i, _ in if let t = i?.tiffRepresentation { try? NSBitmapImageRep(data: t)?.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: f + ".web.png")) }; self.fen?.performClose(nil); DispatchQueue.main.asyncAfter(deadline: .now() + 1) { NSLog("fermée \(self.fen == nil) dock \(NSApp.activationPolicy() == .regular)"); NSApp.terminate(nil) } } } }; return }; lit()
    if essai, env["JARVIS_WAV"] != nil { pret = true; DispatchQueue.main.async { env["JARVIS_PARLE"] != nil ? self.parler() : self.ecouter() } }
    if let q = env["JARVIS_DIT"] { js("lance(\(texte(q)))"); if let f = env["JARVIS_PHOTO"] { DispatchQueue.main.asyncAfter(deadline: .now() + 6) { let c = self.web.window!.contentView!, r = c.bitmapImageRepForCachingDisplay(in: c.bounds)!; c.cacheDisplay(in: c.bounds, to: r); try? r.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: f)); self.web.takeSnapshot(with: nil) { i, _ in if let t = i?.tiffRepresentation { try? NSBitmapImageRep(data: t)?.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: f + ".web.png")) } } } } }
  }
  func texte(_ s: String) -> String { String(data: try! JSONSerialization.data(withJSONObject: [s]), encoding: .utf8)!.dropFirst().dropLast().description }
  func js(_ s: String) { web.evaluateJavaScript("void(" + s + ")") { _, e in if let e { NSLog("js : \(e)") } } }
  func userContentController(_ u: WKUserContentController, didReceive m: WKScriptMessage) {
    guard let b = m.body as? [String: Any], let k = b["k"] as? String else { return }; let v = b["v"] as? Bool ?? false; if essai { NSLog("msg \(b)") }; if k != "zone" { note("page \(k) \(b["v"] ?? "")") }
    switch k {
    case "mode": modeActuel = b["v"] as? String ?? "repos"; lueur.mode(modeActuel); pageR?.evaluateJavaScript("mode(\(texte(modeActuel)))")
    case "r.etat": etatMac()
    case "r.regle": lit(); js("regle()")
    case "r.parler": parler()
    case "r.ecoute": if v != (actif && oreille.marche) { actif = v; v ? ecouter() : { js("dehors()"); ecouter() }() }; if let p = acces, v { _ = p; mAcces() }
    case "r.jj": d.set(v, forKey: "jj"); if v, !CGPreflightListenEventAccess() { mJ() }
    case "r.demarrage": if v != (SMAppService.mainApp.status == .enabled) { mDemarrage() }; etatMac()
    case "r.niveau": oreille.file.async { self.oreille.niveau = v ? { x in self.pageR?.evaluateJavaScript("niveau(\(x))") } : nil }
    case "r.lueur": lueur.mode("ecoute"); fondu?.cancel(); let k = DispatchWorkItem { self.lueur.mode(self.modeActuel) }; fondu = k; DispatchQueue.main.asyncAfter(deadline: .now() + 1.6, execute: k)
    case "r.acces": autorise(b["v"] as? String ?? "")
    case "ouvert": ouvert = v; if v { montre(ile) }; ile.alphaValue = v ? 1 : 0; note("île \(v) bureau actif \(ile.isOnActiveSpace)"); souris(v)
    case "zone": let l = b["l"] as? Double ?? 0, h = b["h"] as? Double ?? 0; zone = NSRect(x: ile.frame.midX - l / 2, y: ile.frame.maxY - h, width: l, height: h); suivre()
    case "eveil": oreille.eveille(v)
    case "son": let id = b["id"] as? String ?? ""; oreille.son { d, hz in var q = URLRequest(url: URL(string: base + "/son?id=\(id)&hz=\(hz)")!); q.httpMethod = "POST"; q.setValue("1", forHTTPHeaderField: "x-jarvis"); q.httpBody = d; URLSession.shared.dataTask(with: q).resume() }
    case "travail": travaux = b["v"] as? Int ?? 0; icone()
    case "copie": NSPasteboard.general.clearContents(); NSPasteboard.general.setString(b["v"] as? String ?? "", forType: .string)
    case "coupe": oreille.file.async { self.oreille.coupe() }
    case "sourd": oreille.file.asyncAfter(deadline: .now() + (v ? 0 : (b["ms"] as? Double ?? 350) / 1000)) { self.oreille.sourd = v; if v { self.oreille.coupe() } }
    default: break }
  }
  // ---------- La fenêtre Réglages : une vraie fenêtre Mac, qui n'existe que lorsqu'elle est ouverte ----------
  var fen: NSWindow?, pageR: Web?, modeActuel = "repos", fondu: DispatchWorkItem?, mail = "", spotify = ""
  func applicationShouldHandleReopen(_ a: NSApplication, hasVisibleWindows f: Bool) -> Bool { reglages(); return false }
  @objc func reglages() {
    if let f = fen { if f.isMiniaturized { f.deminiaturize(nil) }; f.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true); return }
    NSApp.setActivationPolicy(.regular)
    let f = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 900, height: 660), styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false); f.title = "Jarvis"; f.titleVisibility = .hidden; f.titlebarAppearsTransparent = true; f.isReleasedWhenClosed = false; f.minSize = NSSize(width: 760, height: 560); f.delegate = self; f.tabbingMode = .disallowed
    let c = WKWebViewConfiguration(); c.mediaTypesRequiringUserActionForPlayback = []; c.userContentController.add(self, name: "jarvis"); let p = Web(frame: .zero, configuration: c); p.setValue(false, forKey: "drawsBackground"); p.navigationDelegate = self
    let fond = NSVisualEffectView(frame: f.contentLayoutRect); fond.material = .sidebar; fond.blendingMode = .behindWindow; fond.state = .followsWindowActiveState; p.frame = fond.bounds; p.autoresizingMask = [.width, .height]; fond.addSubview(p); f.contentView = fond
    fen = f; pageR = p; if !f.setFrameUsingName("reglages") { f.center() }; f.setFrameAutosaveName("reglages"); chargerReglages(); f.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true)
  }
  func chargerReglages() { pageR?.load(URLRequest(url: URL(string: base + "/reglages")!)) }
  func windowWillClose(_ n: Notification) { guard n.object as? NSWindow === fen else { return }; oreille.file.async { self.oreille.niveau = nil }; pageR?.evaluateJavaScript("part()"); let p = pageR; pageR = nil; fen = nil; DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { p?.configuration.userContentController.removeAllScriptMessageHandlers(); if self.fen == nil { NSApp.setActivationPolicy(.accessory) } } }
  /// oui, non, demande (macOS posera la question) ou inconnu (Mail est fermée)
  static func droit(_ app: String, _ demande: Bool) -> String { let t = NSAppleEventDescriptor(bundleIdentifier: app); guard let a = t.aeDesc else { return "inconnu" }; switch AEDeterminePermissionToAutomateTarget(a, AEEventClass(typeWildCard), AEEventID(typeWildCard), demande) { case noErr: return "oui"; case OSStatus(errAEEventNotPermitted): return "non"; case OSStatus(-1744): return "demande"; default: return "inconnu" } }
  func etatMac() {
    guard pageR != nil else { return }; DispatchQueue.global().async { let m = Self.droit("com.apple.mail", false), s = Self.droit("com.spotify.client", false); DispatchQueue.main.async { self.mail = m; self.spotify = s; self.envoieEtat() } }
  }
  func envoieEtat() {
    let mic = AVCaptureDevice.authorizationStatus(for: .audio), par = SFSpeechRecognizer.authorizationStatus(); let o: [String: Any] = ["fenetre": true, "ecoute": actif && (oreille.marche || eteint), "jj": d.bool(forKey: "jj") && CGPreflightListenEventAccess(), "demarrage": SMAppService.mainApp.status == .enabled, "micro": mic == .authorized ? "oui" : "non", "parole": par == .authorized ? "oui" : "non", "clavier": CGPreflightListenEventAccess() ? "oui" : "non", "mail": mail, "spotify": spotify]
    if let x = try? JSONSerialization.data(withJSONObject: o), let s = String(data: x, encoding: .utf8) { pageR?.evaluateJavaScript("window.mac&&mac(\(s))") }
  }
  /// La première fois, macOS pose sa question. Après un refus, seul l’utilisateur peut l'activer dans les réglages du Mac.
  func autorise(_ k: String) {
    func va(_ p: String) { NSWorkspace.shared.open(URL(string: "x-apple.systempreferences:com.apple.preference.security?\(p)")!) }
    switch k {
    case "micro": if AVCaptureDevice.authorizationStatus(for: .audio) == .notDetermined { AVCaptureDevice.requestAccess(for: .audio) { _ in DispatchQueue.main.async { self.ecouter() } } } else { va("Privacy_Microphone") }
    case "parole": if SFSpeechRecognizer.authorizationStatus() == .notDetermined { SFSpeechRecognizer.requestAuthorization { _ in DispatchQueue.main.async { self.ecouter() } } } else { va("Privacy_SpeechRecognition") }
    case "clavier": mJ()
    case "mail", "spotify": DispatchQueue.global().async { let r = Self.droit(k == "mail" ? "com.apple.mail" : "com.spotify.client", true); DispatchQueue.main.async { if r == "non" { va("Privacy_Automation") }; self.etatMac() } }
    default: break }
  }
  /// Sans menu, copier, coller et ⌘W ne marchent pas dans la fenêtre.
  func menuPrincipal() {
    let m = NSMenu(); func sous(_ t: String, _ l: [(String, Selector?, String)]) { let i = NSMenuItem(), s = NSMenu(title: t); for (n, a, k) in l { n == "-" ? s.addItem(.separator()) : s.addItem(NSMenuItem(title: n, action: a, keyEquivalent: k)) }; i.submenu = s; m.addItem(i) }
    sous("Jarvis", [("Réglages…", #selector(reglages), ","), ("-", nil, ""), ("Masquer Jarvis", #selector(NSApplication.hide(_:)), "h"), ("Quitter Jarvis", #selector(NSApplication.terminate(_:)), "q")])
    sous("Édition", [("Annuler", Selector(("undo:")), "z"), ("Rétablir", Selector(("redo:")), "Z"), ("-", nil, ""), ("Couper", #selector(NSText.cut(_:)), "x"), ("Copier", #selector(NSText.copy(_:)), "c"), ("Coller", #selector(NSText.paste(_:)), "v"), ("Tout sélectionner", #selector(NSText.selectAll(_:)), "a")])
    sous("Fenêtre", [("Placer dans le Dock", #selector(NSWindow.performMiniaturize(_:)), "m"), ("Fermer", #selector(NSWindow.performClose(_:)), "w")]); NSApp.mainMenu = m
  }
  func suivre() { let i = !zone.contains(NSEvent.mouseLocation); if ile.ignoresMouseEvents != i { ile.ignoresMouseEvents = i } }
  func souris(_ v: Bool) { // hors de l'île, les clics passent au travers et la ferment
    ecrans.forEach(NSEvent.removeMonitor); ecrans = []; guard v else { ile.ignoresMouseEvents = true; return }
    let bouge: (NSEvent) -> Void = { _ in self.suivre() }, clic: (NSEvent) -> Void = { _ in if !self.zone.contains(NSEvent.mouseLocation) { self.js("clic()") } }
    if let a = NSEvent.addGlobalMonitorForEvents(matching: .mouseMoved, handler: bouge) { ecrans.append(a) }; if let a = NSEvent.addLocalMonitorForEvents(matching: .mouseMoved, handler: { bouge($0); return $0 }) { ecrans.append(a) }; if let a = NSEvent.addGlobalMonitorForEvents(matching: [.leftMouseDown, .rightMouseDown], handler: clic) { ecrans.append(a) }
    if let a = NSEvent.addLocalMonitorForEvents(matching: [.leftMouseDown, .rightMouseDown], handler: { clic($0); return $0 }) { ecrans.append(a) } // un clic dans la partie transparente de la fenêtre compte aussi
  }
  func raccourci() { // ⌃⌥ J : parler sans dire « Jarvis »
    var t = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed)); InstallEventHandler(GetApplicationEventTarget(), { _, _, _ in DispatchQueue.main.async { (NSApp.delegate as! App).parler() }; return noErr }, 1, &t, nil, nil)
    RegisterEventHotKey(UInt32(kVK_ANSI_J), UInt32(optionKey | controlKey), EventHotKeyID(signature: 0x4A525653, id: 1), GetApplicationEventTarget(), 0, &touche)
  }
  func lancer() {
    guard !quitte, serveur?.isRunning != true else { return }; let v = NSHomeDirectory() + "/.nvm/versions/node", l = (try? FileManager.default.contentsOfDirectory(atPath: v)) ?? []
    guard let n = (l.sorted { $0.compare($1, options: .numeric) == .orderedDescending }.map { "\(v)/\($0)/bin/node" } + ["/opt/homebrew/bin/node", "/usr/local/bin/node"]).first(where: { FileManager.default.isExecutableFile(atPath: $0) }) else { NSLog("node introuvable"); return }
    let p = Process(); p.executableURL = URL(fileURLWithPath: n); p.arguments = ["server.mjs"]; p.currentDirectoryURL = URL(fileURLWithPath: dossier); let j = dossier + "/jarvis.log"; if !FileManager.default.fileExists(atPath: j) { FileManager.default.createFile(atPath: j, contents: nil) }
    if let h = FileHandle(forWritingAtPath: j) { h.truncateFile(atOffset: 0); p.standardOutput = h; p.standardError = h }
    p.terminationHandler = { _ in DispatchQueue.main.async { let t = max(0.5, 5 - Date().timeIntervalSince(self.dernier)); DispatchQueue.main.asyncAfter(deadline: .now() + t) { self.lancer() } } }; dernier = Date(); do { try p.run(); serveur = p } catch { NSLog("\(error)") }
  }
  func menuNeedsUpdate(_ m: NSMenu) {
    m.removeAllItems(); let g = NSMenuItem(title: "Réglages…", action: #selector(reglages), keyEquivalent: ","); g.target = self; m.addItem(g); m.addItem(.separator()); func a(_ t: String, _ s: Selector?, _ on: Bool = false) { let i = NSMenuItem(title: t, action: s, keyEquivalent: ""); i.target = self; i.state = on ? .on : .off; m.addItem(i) }
    a("Écouter « Jarvis »", #selector(mEcoute), actif); if let p = acces { a(p == "Privacy_Microphone" ? "Autoriser le micro…" : "Autoriser la reconnaissance vocale…", #selector(mAcces)) } else if let p = oreille.probleme { a(p, nil) }
    let i = NSMenuItem(title: "Parler maintenant", action: #selector(parler), keyEquivalent: "j"); if prise == nil { a("Autoriser le double J…", #selector(mJ)) }; a("Revoir la dernière réponse", #selector(mRevoir)); i.keyEquivalentModifierMask = [.control, .option]; i.target = self; m.addItem(i); m.addItem(.separator())
    if relie == false { a("Relier mon compte Claude…", #selector(mClaude)) }; if !conso.isEmpty { a(conso, nil) }
    m.addItem(.separator()); a("Ouvrir au démarrage du Mac", #selector(mDemarrage), SMAppService.mainApp.status == .enabled); a("Quitter Jarvis", #selector(mQuitter)); etat()
  }
  func etat() { URLSession.shared.dataTask(with: URL(string: base + "/etat")!) { x, _, _ in guard let x, let r = try? JSONSerialization.jsonObject(with: x) as? [String: Any] else { return }; DispatchQueue.main.async { let f = NumberFormatter(); f.locale = Locale(identifier: "fr_FR"); f.numberStyle = .decimal; let n = r["demandes"] as? Int ?? 0, g = r["gratuites"] as? Int ?? 0; self.relie = r["connecte"] as? Bool; self.conso = n == 0 ? "Aucune demande aujourd’hui" : "Aujourd’hui : \(n) demande\(n > 1 ? "s" : ""), dont \(g) sans token. \(f.string(from: NSNumber(value: r["tokens"] as? Int ?? 0)) ?? "0") tokens" } }.resume() }
  @objc func parler() { guard acces == nil else { mAcces(); return }; js("parler()"); if !oreille.marche { if !actif { actif = true }; DispatchQueue.main.async { self.ecouter() } } }
  @objc func mEcoute() { bascule() }
  @objc func mJ() { CGRequestListenEventAccess(); NSWorkspace.shared.open(URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_ListenEvent")!) }
  @objc func mRevoir() { js("revoir()") }
  @objc func mAcces() { if let p = acces { NSWorkspace.shared.open(URL(string: "x-apple.systempreferences:com.apple.preference.security?\(p)")!) } }
  @objc func mClaude() { var r = URLRequest(url: URL(string: base + "/connexion")!); r.httpMethod = "POST"; r.setValue("1", forHTTPHeaderField: "x-jarvis"); r.httpBody = Data("{}".utf8); URLSession.shared.dataTask(with: r).resume() }
  @objc func mDemarrage() { do { SMAppService.mainApp.status == .enabled ? try SMAppService.mainApp.unregister() : try SMAppService.mainApp.register() } catch { NSLog("\(error)"); SMAppService.openSystemSettingsLoginItems() } }
  @objc func mQuitter() { NSApp.terminate(nil) }
  func applicationWillTerminate(_ n: Notification) { quitte = true; serveur?.terminate() }
}
let app = NSApplication.shared, delegue = App(); app.delegate = delegue; app.setActivationPolicy(.accessory); app.run()
