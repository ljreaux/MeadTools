import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";

import { preparePhotoUpload } from "@/brews/brew-photos-logic";

export type PhotoSource = "camera" | "library";
export type PreparedPhoto = Awaited<ReturnType<typeof preparePhotoUpload>>;

/**
 * Takes or chooses one photo and shrinks it for upload. Resolves to null when
 * the user cancels, and "denied" when the camera isn't allowed.
 * `onPreparing` runs once a photo is picked and work on it starts.
 */
export async function pickPhoto(
  source: PhotoSource,
  onPreparing: () => void
): Promise<PreparedPhoto | "denied" | null> {
  // The system photo picker needs no library permission; only the camera asks.
  if (
    source === "camera" &&
    !(await ImagePicker.requestCameraPermissionsAsync()).granted
  )
    return "denied";
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ["images"],
    quality: 1,
    exif: false
  };
  const result =
    source === "camera"
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  onPreparing();
  return preparePhotoUpload(asset, async (size, quality) => {
    const rendered = await ImageManipulator.manipulate(asset.uri)
      .resize(size)
      .renderAsync();
    const saved = await rendered.saveAsync({
      format: SaveFormat.JPEG,
      compress: quality,
      base64: true
    });
    return saved.base64;
  });
}
