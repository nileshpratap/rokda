# All JS console.log/warn/error output
adb logcat -s ReactNativeJS

# If you want native + JS logs together (verbose, but complete)
adb logcat | grep -i "rokda\|ReactNativeJS\|SmsModule\|SmsBroadcast"




adb logcat -s SmsBroadcastReceiver ReactNativeJS