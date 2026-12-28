package expo.modules.savetodownloads

import android.content.ContentValues
import android.content.Context
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Puts a text file in the phone's Downloads folder. Android lets an app add
 * its own files there without asking for any permission (Android 10 and up).
 */
class SaveToDownloadsModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("SaveToDownloads")

    // Gives back the name it was saved under: Android adds "(1)" when the name is taken.
    AsyncFunction("save") { name: String, mimeType: String, text: String ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
        throw CodedException("Saving to Downloads needs Android 10 or newer.")
      }
      val resolver = context.contentResolver
      val file = ContentValues().apply {
        put(MediaStore.MediaColumns.DISPLAY_NAME, name)
        put(MediaStore.MediaColumns.MIME_TYPE, mimeType)
        put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
        // Hidden from other apps until it is complete.
        put(MediaStore.MediaColumns.IS_PENDING, 1)
      }
      val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, file)
        ?: throw CodedException("The phone wouldn't make a file in Downloads.")
      try {
        val stream = resolver.openOutputStream(uri, "w")
          ?: throw CodedException("The file in Downloads couldn't be opened.")
        stream.use { it.write(text.toByteArray(Charsets.UTF_8)) }
        resolver.update(uri, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
      } catch (e: Exception) {
        // Never leave half a file behind.
        runCatching { resolver.delete(uri, null, null) }
        throw e
      }
      val saved = resolver.query(uri, arrayOf(MediaStore.MediaColumns.DISPLAY_NAME), null, null, null)?.use {
        if (it.moveToFirst()) it.getString(0) else null
      }
      return@AsyncFunction saved ?: name
    }
  }
}
