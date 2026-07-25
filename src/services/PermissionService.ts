import {Platform} from 'react-native';
import {
  check,
  request,
  PERMISSIONS,
  RESULTS,
  openSettings,
} from 'react-native-permissions';

const SMS_PERMISSION = PERMISSIONS.ANDROID.READ_SMS;
const RECEIVE_PERMISSION = PERMISSIONS.ANDROID.RECEIVE_SMS;

export async function requestSmsPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return false;
  }

  try {
    console.log('[Permission] Requesting READ_SMS via react-native-permissions');

    const readResult = await request(SMS_PERMISSION);
    console.log('[Permission] READ_SMS result:', readResult);

    const receiveResult = await request(RECEIVE_PERMISSION);
    console.log('[Permission] RECEIVE_SMS result:', receiveResult);

    if (readResult === RESULTS.BLOCKED || receiveResult === RESULTS.BLOCKED) {
      console.log('[Permission] Blocked — directing user to settings');
      openSettings();
      return false;
    }

    return (
      readResult === RESULTS.GRANTED && receiveResult === RESULTS.GRANTED
    );
  } catch (e) {
    console.error('[Permission] Error', e);
    return false;
  }
}

export async function hasSmsPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return false;
  }

  const readStatus = await check(SMS_PERMISSION);
  const receiveStatus = await check(RECEIVE_PERMISSION);

  const granted =
    readStatus === RESULTS.GRANTED && receiveStatus === RESULTS.GRANTED;

  console.log(
    '[Permission] check READ_SMS:',
    readStatus,
    'RECEIVE_SMS:',
    receiveStatus,
    'granted:',
    granted,
  );

  return granted;
}
