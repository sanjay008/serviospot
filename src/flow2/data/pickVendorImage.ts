import * as ImagePicker from 'expo-image-picker';
import { prepareImage } from '@/api/vendorImages';

export async function pickVendorImage(kind: 'logo' | 'header', permissionError: string) {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted && permission.status === 'denied' && !permission.canAskAgain) {
    throw new Error(permissionError);
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: kind === 'logo' ? [1, 1] : [16, 9],
    quality: 0.7,
    base64: true,
  });
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return;
  return prepareImage(asset.uri, asset.fileName ?? undefined, asset.base64, asset.mimeType);
}

export async function pickPackageImage(permissionError: string) {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted && permission.status === 'denied' && !permission.canAskAgain) {
    throw new Error(permissionError);
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [4, 3],
    quality: 0.7,
    base64: true,
  });
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return;
  return prepareImage(asset.uri, asset.fileName ?? undefined, asset.base64, asset.mimeType, asset.height);
}
