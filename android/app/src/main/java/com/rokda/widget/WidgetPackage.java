package com.rokda.widget;

import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.uimanager.ViewManager;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * WidgetPackage registers the WidgetModule native module with React Native.
 *
 * This package must be added to the getPackages() list in MainApplication.java:
 *
 *   packages.add(new WidgetPackage());
 *
 * This enables the JS side to access NativeModules.WidgetModule.
 */
public class WidgetPackage implements ReactPackage {

    @Override
    public List<NativeModule> createNativeModules(ReactApplicationContext reactContext) {
        List<NativeModule> modules = new ArrayList<>();
        modules.add(new WidgetModule(reactContext));
        return modules;
    }

    @Override
    public List<ViewManager> createViewManagers(ReactApplicationContext reactContext) {
        return Collections.emptyList();
    }
}
