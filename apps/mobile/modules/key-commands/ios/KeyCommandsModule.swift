import ExpoModulesCore
import UIKit

struct KeyCommandRecord: Record {
  @Field var id: String = ""
  @Field var title: String = ""
  @Field var input: String = ""
}

/// Puts the app's keyboard shortcuts in the View menu of the main menu, which
/// the iPadOS menu bar shows, and sends each use to JavaScript.
public class KeyCommandsModule: Module {
  static weak var current: KeyCommandsModule?
  static var commands: [KeyCommandRecord] = []
  static var installed = false

  public func definition() -> ModuleDefinition {
    Name("KeyCommands")

    Events("onKeyCommand")

    OnCreate {
      KeyCommandsModule.current = self
    }

    AsyncFunction("setCommands") { (commands: [KeyCommandRecord]) in
      MainActor.assumeIsolated {
        KeyCommandsModule.apply(commands)
      }
    }.runOnQueue(.main)
  }

  @MainActor
  static func apply(_ commands: [KeyCommandRecord]) {
    self.commands = commands
    guard #available(iOS 26.0, *) else {
      return
    }
    if installed {
      UIMainMenuSystem.shared.setNeedsRebuild()
    } else {
      installed = true
      UIMainMenuSystem.shared.setBuildConfiguration(UIMainMenuSystem.Configuration()) { builder in
        build(builder)
      }
    }
  }

  @MainActor
  static func build(_ builder: UIMenuBuilder) {
    let children = commands.map { command in
      UIKeyCommand(
        title: command.title,
        action: #selector(UIApplication.meadToolsKeyCommand(_:)),
        input: command.input,
        modifierFlags: .command,
        propertyList: command.id
      )
    }
    guard !children.isEmpty else {
      return
    }
    builder.insertChild(
      UIMenu(title: "", options: .displayInline, children: children),
      atStartOfMenu: .view
    )
  }

  func send(_ id: String) {
    sendEvent("onKeyCommand", ["id": id])
  }
}

extension UIApplication {
  // UIKit sends a menu command up the responder chain, which ends at the
  // application, so the command works whatever has focus.
  @objc func meadToolsKeyCommand(_ sender: UIKeyCommand) {
    guard let id = sender.propertyList as? String else {
      return
    }
    KeyCommandsModule.current?.send(id)
  }
}
