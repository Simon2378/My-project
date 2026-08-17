// Saves a base64-encoded PNG by handing it to the OS share sheet, where
// "Save Image"/"Save to Photos" drops it in the gallery. Native only.
//
// This used to go through expo-media-library's direct Asset.create(),
// which needs the app's own write permission to the photo library —
// that requires a custom native permission entry (see the expo-media-library
// plugin config in app.json), which only takes effect in a custom dev-client
// build. Expo Go is a fixed, pre-built app that can't pick up a project's
// custom native config at runtime, so that path silently failed there.
// Going through the share sheet instead sidesteps the whole permission
// question — it's the OS's own extension handling the save, not this app
// writing directly — so it works the same in Expo Go as in a real build.
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

export async function saveImageToGallery(
  base64Png: string,
  fileName: string,
): Promise<void> {
  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error("Sharing isn't available on this device.");
  }
  const file = new File(Paths.cache, fileName);
  file.write(base64Png, { encoding: "base64" });
  await Sharing.shareAsync(file.uri, {
    mimeType: "image/png",
    dialogTitle: "Save QR code",
  });
}
