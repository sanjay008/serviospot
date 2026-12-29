import AsyncStorage from '@react-native-async-storage/async-storage';

export const FIRST_SETUP_KEY = 'serviospot.firstSetupDone';

export async function loadFirstSetupDone() {
  try {
    return (await AsyncStorage.getItem(FIRST_SETUP_KEY)) === '1';
  } catch {
    return false;
  }
}

export async function saveFirstSetupDone() {
  await AsyncStorage.setItem(FIRST_SETUP_KEY, '1');
}

export function isPostcode(value: string) {
  const text = value.trim();
  return /^\d{4}\s?[A-Za-z]{2}$/.test(text) || /^\d{6}$/.test(text);
}
