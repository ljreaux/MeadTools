package expo.modules.keycommands

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.lang.ref.WeakReference

class KeyCommandRecord : Record {
  @Field var id: String = ""
  @Field var title: String = ""
  @Field var input: String = ""
}

/**
 * Sends the app's keyboard shortcuts (Ctrl with a key) and Escape to
 * JavaScript. The activity handler in KeyCommandsPackage sees the key presses.
 */
class KeyCommandsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("KeyCommands")

    Events("onKeyCommand", "onEscape")

    OnCreate {
      current = WeakReference(this@KeyCommandsModule)
    }

    OnDestroy {
      if (current?.get() === this@KeyCommandsModule) {
        current = null
      }
    }

    AsyncFunction("setCommands") { commands: List<KeyCommandRecord> ->
      KeyCommandsModule.commands = commands.associate { it.input.lowercase() to it.id }
    }
  }

  companion object {
    @Volatile
    private var current: WeakReference<KeyCommandsModule>? = null

    @Volatile
    private var commands: Map<String, String> = emptyMap()

    val isActive: Boolean
      get() = current?.get() != null

    /** The command for a key pressed with Ctrl, if there is one. */
    fun commandFor(input: String): String? = commands[input.lowercase()]

    fun sendCommand(id: String) {
      current?.get()?.sendEvent("onKeyCommand", mapOf("id" to id))
    }

    fun sendEscape() {
      current?.get()?.sendEvent("onEscape", mapOf<String, Any?>())
    }
  }
}
