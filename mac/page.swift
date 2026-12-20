// Lire la page ouverte dans le navigateur et agir dessus, par l'accessibilité du Mac (la voie des lecteurs d'écran).
// Usage : page droit | demande | qui | lire [pid] | agir <pid> (ordres JSON sur l'entrée) | menu <pid> <touche> [maj]
import AppKit
import ApplicationServices
typealias E = AXUIElement
let NAVIGATEURS = ["company.thebrowser.dia", "com.apple.Safari", "com.google.Chrome", "company.thebrowser.Browser", "com.brave.Browser", "com.microsoft.edgemac"]
func sort(_ o: Any) -> Never { FileHandle.standardOutput.write(try! JSONSerialization.data(withJSONObject: o, options: [.fragmentsAllowed])); exit(0) }
func a(_ e: E, _ k: String) -> AnyObject? { var v: AnyObject?; return AXUIElementCopyAttributeValue(e, k as CFString, &v) == .success ? v : nil }
func s(_ e: E, _ k: String) -> String { let v = a(e, k); return (v as? String) ?? (v as? NSNumber)?.stringValue ?? "" }
func el(_ v: AnyObject?) -> E? { guard let v, CFGetTypeID(v) == AXUIElementGetTypeID() else { return nil }; return (v as! E) }
func enfants(_ e: E) -> [E] { (a(e, "AXChildren") as? [E]) ?? [] }
func taille(_ e: E) -> CGFloat { var z = CGSize.zero; if let v = a(e, "AXSize"), CFGetTypeID(v) == AXValueGetTypeID() { AXValueGetValue(v as! AXValue, .cgSize, &z) }; return z.width * z.height }
/// Le navigateur utilisé en dernier : celui dont une fenêtre est la plus en avant
func navigateur() -> NSRunningApplication? {
  let apps = NSWorkspace.shared.runningApplications.filter { NAVIGATEURS.contains($0.bundleIdentifier ?? "") }
  func avec(_ o: CGWindowListOption) -> [NSRunningApplication] { ((CGWindowListCopyWindowInfo([o, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]]) ?? []).compactMap { f in
    guard (f[kCGWindowLayer as String] as? Int) == 0, let b = f[kCGWindowBounds as String] as? [String: Any], (b["Width"] as? Double ?? 0) > 600, (b["Height"] as? Double ?? 0) > 300, let n = f[kCGWindowOwnerPID as String] as? Int else { return nil }; return apps.first { Int($0.processIdentifier) == n } } }
  if let x = avec(.optionOnScreenOnly).first { return x }
  let loin = avec(.optionAll) // sur un autre bureau : un navigateur lancé sans fenêtre ne compte pas
  for id in NAVIGATEURS { if let x = loin.first(where: { $0.bundleIdentifier == id }) { return x } }
  for id in NAVIGATEURS { if let x = apps.first(where: { $0.bundleIdentifier == id }) { return x } }; return nil
}
let fin = Date().addingTimeInterval(9)
var vues = 0
func zone(_ app: E) -> E? { // la fenêtre active d'abord ; un petit panneau sans page ne doit pas cacher la vraie
  let l = [el(a(app, "AXFocusedWindow")), el(a(app, "AXMainWindow"))].compactMap { $0 } + ((a(app, "AXWindows") as? [E]) ?? []); vues = l.count
  for f in l { if let z = zoneDe(f) { return z } }; return nil
}
func zoneDe(_ f: E) -> E? { // la plus grande page web de la fenêtre
  var pile = [f], best: E?, t: CGFloat = 0, n = 0
  while let e = pile.popLast(), n < 4000, Date() < fin { n += 1
    if s(e, "AXRole") == "AXWebArea" { let z = taille(e), u = (a(e, "AXURL") as? URL)?.scheme ?? ""; if z > t, ["http", "https", "file"].contains(u) { t = z; best = e }; continue }
    pile.append(contentsOf: enfants(e)) }
  return best
}
let AGIR: Set<String> = ["AXLink", "AXButton", "AXTextField", "AXTextArea", "AXCheckBox", "AXRadioButton", "AXPopUpButton", "AXComboBox", "AXMenuItem", "AXMenuButton", "AXTabButton", "AXSearchField", "AXSwitch"]
struct Objet { let e: E, role: String, nom: String, valeur: String, secret: Bool }
func propre(_ t: String) -> String { t.components(separatedBy: .whitespacesAndNewlines).filter { !$0.isEmpty }.joined(separator: " ") }
func texteDe(_ e: E, _ p: Int = 0) -> String { if p > 6 { return "" }; let r = s(e, "AXRole"); if r == "AXStaticText" { return s(e, "AXValue") }; if r == "AXImage" { return s(e, "AXDescription") }; return enfants(e).prefix(12).map { texteDe($0, p + 1) }.joined(separator: " ") }
func parcours(_ racine: E) -> (String, [Objet]) {
  var t = "", l: [Objet] = [], n = 0
  func va(_ e: E, _ p: Int) {
    n += 1; if n > 14000 || p > 90 || Date() > fin { return }
    let r = s(e, "AXRole")
    if r == "AXStaticText" { t += s(e, "AXValue") + " "; return }
    if AGIR.contains(r) {
      let sub = s(e, "AXSubrole"), champ = r == "AXTextField" || r == "AXTextArea" || r == "AXComboBox", secret = sub == "AXSecureTextField"
      var nom = propre(s(e, "AXTitle")); if nom.isEmpty { nom = propre(s(e, "AXDescription")) }
      if nom.isEmpty, let x = el(a(e, "AXTitleUIElement")) { nom = propre(texteDe(x)); if nom.isEmpty { nom = propre(s(x, "AXValue")) } }
      if nom.isEmpty, !champ { nom = propre(texteDe(e)) }; if nom.isEmpty { nom = propre(s(e, "AXPlaceholderValue")) }; if nom.isEmpty { nom = propre(s(e, "AXHelp")) }
      if (a(e, "AXEnabled") as? Bool) != false, !nom.isEmpty || champ { l.append(Objet(e: e, role: r, nom: String(nom.prefix(120)), valeur: secret ? "" : String(s(e, "AXValue").prefix(120)), secret: secret)); t += champ ? "[champ \(l.count) : \(nom)] " : "[\(l.count)] \(nom) " }
      if r != "AXLink" && r != "AXButton" && !champ { for c in enfants(e) { va(c, p + 1) } }
      return }
    for c in enfants(e) { va(c, p + 1) }
    if ["AXHeading", "AXGroup", "AXRow", "AXList", "AXParagraph"].contains(r), !t.hasSuffix("\n"), !t.isEmpty { t += "\n" }
  }
  va(racine, 0); return (t.components(separatedBy: "\n").map(propre).filter { !$0.isEmpty }.joined(separator: "\n"), l)
}
func ouvre(_ pid: pid_t) -> (E, E)? { // Chromium ne construit l'arbre que si on le demande
  let app = AXUIElementCreateApplication(pid); AXUIElementSetMessagingTimeout(app, 2)
  if AXUIElementSetAttributeValue(app, "AXManualAccessibility" as CFString, true as CFTypeRef) != .success { AXUIElementSetAttributeValue(app, "AXEnhancedUserInterface" as CFString, true as CFTypeRef) }
  let max = Date().addingTimeInterval(4); while Date() < max { if let z = zone(app), !enfants(z).isEmpty { return (app, z) }; usleep(150000) }; return nil
}
func objet(_ o: Objet, _ i: Int) -> [String: Any] { ["n": i + 1, "role": o.role, "nom": o.nom, "valeur": o.valeur, "secret": o.secret] }
func page(_ z: E) -> [String: Any] { let (t, l) = parcours(z); return ["url": (a(z, "AXURL") as? URL)?.absoluteString ?? "", "titre": s(z, "AXTitle"), "texte": String(t.prefix(60000)), "objets": l.enumerated().map { objet($1, $0) }] }

/// Ce qui change quand un clic a vraiment eu lieu : adresse, titre, état de l'élément, champ actif, fenêtres.
func temoin(_ app: E, _ z: E, _ e: E) -> [String] { let g = el(a(app, "AXFocusedUIElement")); return [(a(z, "AXURL") as? URL)?.absoluteString ?? "", s(z, "AXTitle"), s(e, "AXValue"), s(e, "AXExpanded"), s(e, "AXSelected"), g.map { s($0, "AXRole") + s($0, "AXTitle") } ?? "", String((a(app, "AXWindows") as? [E])?.count ?? 0)] }
func reagi(_ app: E, _ z: E, _ e: E, _ av: [String], _ texte: String?) -> Bool {
  let max = Date().addingTimeInterval(1.2); while Date() < max { usleep(60000); if temoin(app, z, e) != av { return true }; if let texte, parcours(z).0 != texte { return true } }; return false
}
/// Dia répond « fait » à AXPress sans rien faire : on sélectionne l'élément, on vérifie que c'est bien lui, puis on tape la touche, envoyée à Dia seul.
func appuie(_ c: Objet, _ pid: pid_t) -> String? {
  guard NSRunningApplication(processIdentifier: pid)?.bundleIdentifier == "company.thebrowser.dia" else { return AXUIElementPerformAction(c.e, "AXPress" as CFString) == .success ? nil : "clic" }
  AXUIElementSetAttributeValue(c.e, "AXFocused" as CFString, true as CFTypeRef)
  let max = Date().addingTimeInterval(0.8); while (a(c.e, "AXFocused") as? Bool) != true { if Date() > max { return "clic" }; usleep(20000) }
  let touche: CGKeyCode = ["AXLink", "AXButton", "AXMenuItem"].contains(c.role) ? 36 : 49 // Entrée, ou Espace pour une case ou une liste
  for bas in [true, false] { guard let k = CGEvent(keyboardEventSource: nil, virtualKey: touche, keyDown: bas) else { return "clic" }; k.flags = []; k.postToPid(pid) }; return nil
}

let arg = CommandLine.arguments, quoi = arg.count > 1 ? arg[1] : ""
if quoi == "droit" { sort(AXIsProcessTrusted()) }
if quoi == "demande" { sort(AXIsProcessTrustedWithOptions([kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary)) }
if quoi == "qui" { if let n = navigateur() { sort(["pid": Int(n.processIdentifier), "app": n.localizedName ?? "", "id": n.bundleIdentifier ?? ""]) }; sort(["erreur": "ferme"]) }
guard AXIsProcessTrusted() else { sort(["erreur": "droit"]) }
guard let pid = arg.count > 2 ? pid_t(arg[2]) : navigateur()?.processIdentifier else { sort(["erreur": "ferme"]) }
switch quoi {
case "lire": guard let (_, z) = ouvre(pid) else { sort(["erreur": "vide", "fenetres": vues]) }; sort(page(z))
case "menu": // un raccourci du menu du navigateur : [ ] r t, sans le mettre au premier plan
  let touche = arg[3].lowercased(), maj = arg.count > 4 ? 1 : 0, app = AXUIElementCreateApplication(pid); guard let b = el(a(app, "AXMenuBar")) else { sort(["erreur": "menu"]) }
  for m in enfants(b).dropFirst() { for l in enfants(m) { for i in enfants(l) where s(i, "AXMenuItemCmdChar").lowercased() == touche && (a(i, "AXMenuItemCmdModifiers") as? Int ?? 0) == maj { if (a(i, "AXEnabled") as? Bool) == false { sort(["erreur": "grise"]) }; sort(["ok": AXUIElementPerformAction(i, "AXPress" as CFString) == .success]) } } }
  sort(["erreur": "menu"])
case "agir":
  let d = FileHandle.standardInput.readDataToEndOfFile(); guard let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let ordres = o["ordres"] as? [[String: Any]], let (app, z) = ouvre(pid) else { sort(["erreur": "vide"]) }
  if let u = o["url"] as? String, u != (a(z, "AXURL") as? URL)?.absoluteString ?? "" { sort(["erreur": "change"]) } // la page a changé depuis la lecture : on ne touche à rien
  let debut = Date(), (t0, l) = parcours(z), petite = Date().timeIntervalSince(debut) < 0.25; var r: [[String: Any]] = []
  for x in ordres { // l'objet doit avoir le même nom et le même rôle qu'à la lecture
    let n = (x["n"] as? Int ?? 0) - 1, nom = x["nom"] as? String ?? "", role = x["role"] as? String ?? ""; let ok = { (k: Objet) in k.nom == nom && k.role == role }
    guard let c = l.indices.contains(n) && ok(l[n]) ? l[n] : { let m = l.filter(ok); return m.count == 1 ? m[0] : nil }() else { r.append(["erreur": "change"]); continue }
    if let v = x["texte"] as? String { if c.secret { r.append(["erreur": "secret"]); continue }
      AXUIElementSetAttributeValue(c.e, "AXFocused" as CFString, true as CFTypeRef); let e = AXUIElementSetAttributeValue(c.e, "AXValue" as CFString, v as CFTypeRef); usleep(120000); let lu = s(c.e, "AXValue"); r.append(e == .success && lu == v ? ["ok": true] : ["erreur": "champ", "lu": lu])
      if x["valide"] as? Bool == true { r[r.count - 1]["valide"] = AXUIElementPerformAction(c.e, "AXConfirm" as CFString) == .success }
    } else { AXUIElementPerformAction(c.e, "AXScrollToVisible" as CFString); let av = temoin(app, z, c.e); if let e = appuie(c, pid) { r.append(["erreur": e]); continue }; r.append(["ok": true, "vu": reagi(app, z, c.e, av, petite ? t0 : nil)]) } }
  sort(["faits": r])
default: sort(["erreur": "usage"]) }
