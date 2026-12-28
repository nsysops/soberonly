const fs = require('fs');
const path = require('path');
const {
  withEntitlementsPlist,
  withAndroidManifest,
  withDangerousMod,
} = require('@expo/config-plugins');

const DEFAULT_APP_GROUP = 'group.com.soberonly.app';

function applyWidgetEntitlements(entitlements, appGroup = DEFAULT_APP_GROUP) {
  const existing = Array.isArray(entitlements['com.apple.security.application-groups'])
    ? entitlements['com.apple.security.application-groups']
    : [];
  const next = existing.includes(appGroup) ? existing : [...existing, appGroup];
  return {
    ...entitlements,
    'com.apple.security.application-groups': next,
  };
}

function applyAndroidWidgetManifest(androidManifest) {
  const manifest = androidManifest.manifest || androidManifest;
  const application = manifest.application && manifest.application[0];
  if (!application) return androidManifest;

  const receiverName = '.widgets.SoberOnlyWidgetReceiver';
  const existingReceivers = Array.isArray(application.receiver) ? application.receiver : [];
  const filtered = existingReceivers.filter(
    (r) => !(r.$ && r.$['android:name'] === receiverName)
  );

  filtered.push({
    $: {
      'android:name': receiverName,
      'android:exported': 'true',
      'android:label': 'SoberOnly Plan',
    },
    'intent-filter': [
      {
        action: [{ $: { 'android:name': 'android.appwidget.action.APPWIDGET_UPDATE' } }],
      },
    ],
    'meta-data': [
      {
        $: {
          'android:name': 'android.appwidget.provider',
          'android:resource': '@xml/soberonly_widget_info',
        },
      },
    ],
  });

  application.receiver = filtered;
  return androidManifest;
}

function buildIosWidgetSwift(appGroup = DEFAULT_APP_GROUP) {
  return `import WidgetKit
import SwiftUI

struct SoberOnlyWidgetEntry: TimelineEntry {
  let date: Date
  let planTitle: String
  let planDetail: String
  let counterTitle: String
  let counterDetail: String
  let discreetMode: Bool
}

struct SoberOnlyProvider: TimelineProvider {
  private let appGroup = "${appGroup}"

  private func loadEntry() -> SoberOnlyWidgetEntry {
    let defaults = UserDefaults(suiteName: appGroup)
    let discreet = defaults?.object(forKey: "so_widget_discreet") as? Bool ?? true
    let planTitle = defaults?.string(forKey: "so_widget_plan_title") ?? "Evening plan"
    let planDetail = defaults?.string(forKey: "so_widget_plan_detail") ?? "Open app to view schedule"
    let counterTitle = discreet ? "Hidden" : (defaults?.string(forKey: "so_widget_counter_title") ?? "Opt-in only")
    let counterDetail = discreet ? "Tap to unlock" : (defaults?.string(forKey: "so_widget_counter_detail") ?? "Off by default")
    return SoberOnlyWidgetEntry(
      date: Date(),
      planTitle: discreet ? "Evening plan" : planTitle,
      planDetail: discreet ? "Scheduled plan" : planDetail,
      counterTitle: counterTitle,
      counterDetail: counterDetail,
      discreetMode: discreet
    )
  }

  func placeholder(in context: Context) -> SoberOnlyWidgetEntry {
    loadEntry()
  }

  func getSnapshot(in context: Context, completion: @escaping (SoberOnlyWidgetEntry) -> Void) {
    completion(loadEntry())
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<SoberOnlyWidgetEntry>) -> Void) {
    let entry = loadEntry()
    let nextUpdate = Calendar.current.date(byAdding: .minute, value: 30, to: Date()) ?? Date()
    completion(Timeline(entries: [entry], policy: .after(nextUpdate)))
  }
}

struct NextPlanWidgetView: View {
  let entry: SoberOnlyWidgetEntry

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      Text("Next Plan")
        .font(.caption.bold())
        .foregroundColor(Color(red: 1.0, green: 0.35, blue: 0.17))
      Text(entry.planTitle)
        .font(.subheadline.bold())
        .foregroundColor(Color(red: 0.07, green: 0.07, blue: 0.09))
      Text(entry.planDetail)
        .font(.caption)
        .foregroundColor(Color(red: 0.42, green: 0.42, blue: 0.46))
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    .padding(12)
    .containerBackground(Color(red: 0.97, green: 0.96, blue: 0.94), for: .widget)
  }
}

struct PrivateCounterWidgetView: View {
  let entry: SoberOnlyWidgetEntry

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      Text("Private Counter")
        .font(.caption.bold())
        .foregroundColor(Color(red: 0.12, green: 0.48, blue: 0.33))
      Text(entry.counterTitle)
        .font(.subheadline.bold())
        .foregroundColor(Color(red: 0.07, green: 0.07, blue: 0.09))
      Text(entry.counterDetail)
        .font(.caption)
        .foregroundColor(Color(red: 0.42, green: 0.42, blue: 0.46))
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    .padding(12)
    .containerBackground(Color(red: 0.97, green: 0.96, blue: 0.94), for: .widget)
  }
}

struct NextPlanWidget: Widget {
  let kind: String = "SoberOnlyNextPlanWidget"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: SoberOnlyProvider()) { entry in
      NextPlanWidgetView(entry: entry)
    }
    .configurationDisplayName("Next Plan")
    .description("Shows your next plan with Discreet Mode enabled by default.")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
  }
}

struct PrivateCounterWidget: Widget {
  let kind: String = "SoberOnlyPrivateCounterWidget"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: SoberOnlyProvider()) { entry in
      PrivateCounterWidgetView(entry: entry)
    }
    .configurationDisplayName("Private Counter")
    .description("Optional private day counter hidden until you opt in.")
    .supportedFamilies([.systemSmall, .accessoryRectangular])
  }
}

@main
struct SoberOnlyWidgetsBundle: WidgetBundle {
  var body: some Widget {
    NextPlanWidget()
    PrivateCounterWidget()
  }
}
`;
}

function buildIosWidgetInfoPlist() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDisplayName</key>
  <string>SoberOnly Widgets</string>
  <key>NSExtension</key>
  <dict>
    <key>NSExtensionPointIdentifier</key>
    <string>com.apple.widgetkit-extension</string>
  </dict>
</dict>
</plist>
`;
}

function buildIosWidgetEntitlements(appGroup = DEFAULT_APP_GROUP) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>com.apple.security.application-groups</key>
  <array>
    <string>${appGroup}</string>
  </array>
</dict>
</plist>
`;
}

function buildAndroidWidgetInfoXml() {
  return `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
  android:minWidth="146dp"
  android:minHeight="110dp"
  android:updatePeriodMillis="1800000"
  android:resizeMode="horizontal|vertical"
  android:widgetCategory="home_screen|keyguard"
  android:description="@string/app_name" />
`;
}

function buildAndroidGlanceKotlin(packageName = 'com.soberonly.app') {
  return `package ${packageName}.widgets

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.provideContent
import androidx.glance.background
import androidx.glance.color.ColorProvider
import androidx.glance.layout.Column
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.padding
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import androidx.compose.ui.graphics.Color

class SoberOnlyWidget : GlanceAppWidget() {
  override suspend fun provideGlance(context: Context, id: GlanceId) {
    val prefs = context.getSharedPreferences("so_widget_prefs", Context.MODE_PRIVATE)
    val discreet = prefs.getBoolean("discreet_mode", true)
    val title = if (discreet) "Evening plan" else (prefs.getString("plan_title", "Evening plan") ?: "Evening plan")
    val detail = if (discreet) "Scheduled plan" else (prefs.getString("plan_detail", "Open app to view schedule") ?: "Open app to view schedule")

    provideContent {
      SoberOnlyWidgetContent(title = title, detail = detail)
    }
  }
}

@Composable
private fun SoberOnlyWidgetContent(title: String, detail: String) {
  Column(
    modifier = GlanceModifier
      .fillMaxSize()
      .background(ColorProvider(day = Color(0xFFF7F5F0), night = Color(0xFFF7F5F0)))
      .padding(12.dp)
  ) {
    Text(
      text = "Next Plan",
      style = TextStyle(color = ColorProvider(day = Color(0xFFFF5A2C), night = Color(0xFFFF5A2C)))
    )
    Text(
      text = title,
      style = TextStyle(color = ColorProvider(day = Color(0xFF121318), night = Color(0xFF121318)))
    )
    Text(
      text = detail,
      style = TextStyle(color = ColorProvider(day = Color(0xFF6A6C76), night = Color(0xFF6A6C76)))
    )
  }
}

class SoberOnlyWidgetReceiver : GlanceAppWidgetReceiver() {
  override val glanceAppWidget: GlanceAppWidget = SoberOnlyWidget()
}
`;
}

function withSoberOnlyWidgets(config, props = {}) {
  const appGroup = props.appGroup || DEFAULT_APP_GROUP;
  const androidPackage = (config.android && config.android.package) || 'com.soberonly.app';

  // iOS App Group entitlement
  config = withEntitlementsPlist(config, (cfg) => {
    cfg.modResults = applyWidgetEntitlements(cfg.modResults, appGroup);
    return cfg;
  });

  // iOS WidgetKit extension scaffold generated during CNG prebuild
  config = withDangerousMod(config, [
    'ios',
    async (cfg) => {
      const targetDir = path.join(cfg.modRequest.platformProjectRoot, 'SoberOnlyWidgets');
      fs.mkdirSync(targetDir, { recursive: true });
      fs.writeFileSync(path.join(targetDir, 'SoberOnlyWidgets.swift'), buildIosWidgetSwift(appGroup), 'utf8');
      fs.writeFileSync(path.join(targetDir, 'Info.plist'), buildIosWidgetInfoPlist(), 'utf8');
      fs.writeFileSync(
        path.join(targetDir, 'SoberOnlyWidgets.entitlements'),
        buildIosWidgetEntitlements(appGroup),
        'utf8'
      );
      return cfg;
    },
  ]);

  // Android Glance AppWidget receiver registration
  config = withAndroidManifest(config, (cfg) => {
    cfg.modResults = applyAndroidWidgetManifest(cfg.modResults);
    return cfg;
  });

  // Android Glance widget XML + Kotlin source generated during CNG prebuild
  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const resXmlDir = path.join(
        cfg.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'res',
        'xml'
      );
      const pkgPath = androidPackage.split('.').join(path.sep);
      const kotlinDir = path.join(
        cfg.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        pkgPath,
        'widgets'
      );
      fs.mkdirSync(resXmlDir, { recursive: true });
      fs.mkdirSync(kotlinDir, { recursive: true });
      fs.writeFileSync(
        path.join(resXmlDir, 'soberonly_widget_info.xml'),
        buildAndroidWidgetInfoXml(),
        'utf8'
      );
      fs.writeFileSync(
        path.join(kotlinDir, 'SoberOnlyWidget.kt'),
        buildAndroidGlanceKotlin(androidPackage),
        'utf8'
      );
      return cfg;
    },
  ]);

  return config;
}

module.exports = withSoberOnlyWidgets;
module.exports.DEFAULT_APP_GROUP = DEFAULT_APP_GROUP;
module.exports.applyWidgetEntitlements = applyWidgetEntitlements;
module.exports.applyAndroidWidgetManifest = applyAndroidWidgetManifest;
module.exports.buildIosWidgetSwift = buildIosWidgetSwift;
module.exports.buildAndroidGlanceKotlin = buildAndroidGlanceKotlin;
