package expo.modules.keycommands

import android.content.Context
import android.view.KeyEvent
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityHandler

class KeyCommandsPackage : Package {
  override fun createReactActivityHandlers(activityContext: Context?): List<ReactActivityHandler> =
    listOf(KeyCommandsActivityHandler())
}

/**
 * Gets the key presses no view used, before React Native does: Ctrl with a
 * shortcut's key, and Escape. A held key sends its shortcut once.
 */
class KeyCommandsActivityHandler : ReactActivityHandler {
  override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
    if (event == null || !KeyCommandsModule.isActive) {
      return false
    }
    if (keyCode == KeyEvent.KEYCODE_ESCAPE && event.hasNoModifiers()) {
      if (event.repeatCount == 0) {
        KeyCommandsModule.sendEscape()
      }
      return true
    }
    if (!event.hasModifiers(KeyEvent.META_CTRL_ON)) {
      return false
    }
    val character = event.getUnicodeChar(0)
    if (character == 0) {
      return false
    }
    val id = KeyCommandsModule.commandFor(character.toChar().toString()) ?: return false
    if (event.repeatCount == 0) {
      KeyCommandsModule.sendCommand(id)
    }
    return true
  }
}
