const fs = require('fs');
const path = require('path');
const {
  withInfoPlist,
  withAndroidManifest,
  withDangerousMod,
  withXcodeProject,
  AndroidConfig,
} = require('@expo/config-plugins');

const DEFAULT_ICONS = [
  {
    name: 'ClassicSun',
    label: 'Classic Sun',
    iosIcon: './assets/icons/classic-sun.png',
    androidIcon: './assets/icons/classic-sun.png',
    isDefault: true,
  },
  {
    name: 'QuietPath',
    label: 'Quiet Path',
    iosIcon: './assets/icons/quiet-path.png',
    androidIcon: './assets/icons/quiet-path.png',
    isDefault: false,
  },
  {
    name: 'CalendarMark',
    label: 'Calendar Mark',
    iosIcon: './assets/icons/calendar-mark.png',
    androidIcon: './assets/icons/calendar-mark.png',
    isDefault: false,
  },
  {
    name: 'WarmHorizon',
    label: 'Warm Horizon',
    iosIcon: './assets/icons/warm-horizon.png',
    androidIcon: './assets/icons/warm-horizon.png',
    isDefault: false,
  },
];

function toAndroidResourceName(iconName) {
  return `ic_launcher_${iconName.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase()}`;
}

function resolveXcodeIconResourcePath(projectName, iconName, scale, hasProjectGroup) {
  return hasProjectGroup
    ? `AlternateIcons/${iconName}${scale}.png`
    : `${projectName}/AlternateIcons/${iconName}${scale}.png`;
}

function buildIosAlternateIconsDict(icons) {
  const dict = {};
  for (const icon of icons) {
    if (icon.isDefault) continue;
    dict[icon.name] = {
      CFBundleIconFiles: [icon.name],
      UIPrerenderedIcon: false,
    };
  }
  return dict;
}

function applyDiscreetIconsToInfoPlist(infoPlist, icons) {
  const alternateIcons = buildIosAlternateIconsDict(icons);
  const iconConfig = {
    CFBundlePrimaryIcon: {
      CFBundleIconFiles: ['AppIcon'],
      UIPrerenderedIcon: false,
    },
    CFBundleAlternateIcons: alternateIcons,
  };
  return {
    ...infoPlist,
    CFBundleIcons: {
      ...(infoPlist.CFBundleIcons || {}),
      ...iconConfig,
    },
    'CFBundleIcons~ipad': {
      ...(infoPlist['CFBundleIcons~ipad'] || {}),
      ...iconConfig,
    },
  };
}

function applyDiscreetIconsToAndroidManifest(androidManifest, icons) {
  const manifest = androidManifest.manifest || androidManifest;
  const application = manifest.application && manifest.application[0];
  if (!application) return androidManifest;

  const activities = Array.isArray(application.activity) ? application.activity : [];
  const mainActivity = activities.find(
    (act) => act.$ && (act.$['android:name'] === '.MainActivity' || act.$['android:name'].endsWith('.MainActivity'))
  );

  if (mainActivity && Array.isArray(mainActivity['intent-filter'])) {
    mainActivity['intent-filter'] = mainActivity['intent-filter'].map((filter) => {
      const categories = Array.isArray(filter.category) ? filter.category : [];
      const filteredCategories = categories.filter(
        (cat) => !(cat.$ && cat.$['android:name'] === 'android.intent.category.LAUNCHER')
      );
      return { ...filter, category: filteredCategories };
    }).filter((filter) => {
      const hasAction = Array.isArray(filter.action) && filter.action.length > 0;
      const hasCategory = Array.isArray(filter.category) && filter.category.length > 0;
      const hasData = Array.isArray(filter.data) && filter.data.length > 0;
      return hasData || (hasAction && hasCategory);
    });
    mainActivity.$['android:exported'] = 'true';
  }

  const targetName = (mainActivity && mainActivity.$ && mainActivity.$['android:name']) || '.MainActivity';
  const existingAliases = Array.isArray(application['activity-alias']) ? application['activity-alias'] : [];
  const aliasNames = new Set(icons.map((i) => `.MainActivity${i.name}`));
  const preservedAliases = existingAliases.filter((a) => !(a.$ && aliasNames.has(a.$['android:name'])));

  const newAliases = icons.map((icon) => ({
    $: {
      'android:name': `.MainActivity${icon.name}`,
      'android:enabled': icon.isDefault ? 'true' : 'false',
      'android:exported': 'true',
      'android:icon': `@mipmap/${toAndroidResourceName(icon.name)}`,
      'android:label': '@string/app_name',
      'android:targetActivity': targetName,
    },
    'intent-filter': [
      {
        action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
        category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
      },
    ],
  }));

  application['activity-alias'] = [...preservedAliases, ...newAliases];
  return androidManifest;
}

function withDiscreetAppIcons(config, props = {}) {
  const icons = Array.isArray(props.icons) && props.icons.length > 0 ? props.icons : DEFAULT_ICONS;

  // iOS Info.plist alternate icon declarations
  config = withInfoPlist(config, (cfg) => {
    cfg.modResults = applyDiscreetIconsToInfoPlist(cfg.modResults, icons);
    return cfg;
  });

  // iOS copy alternate icon PNGs into project directory during CNG prebuild
  config = withDangerousMod(config, [
    'ios',
    async (cfg) => {
      const projectRoot = cfg.modRequest.projectRoot;
      const platformRoot = cfg.modRequest.platformProjectRoot;
      const projectName = cfg.modRequest.projectName || 'SoberOnly';
      const targetDir = path.join(platformRoot, projectName, 'AlternateIcons');
      fs.mkdirSync(targetDir, { recursive: true });
      for (const icon of icons) {
        if (icon.isDefault || !icon.iosIcon) continue;
        const src = path.resolve(projectRoot, icon.iosIcon);
        if (fs.existsSync(src)) {
          fs.copyFileSync(src, path.join(targetDir, `${icon.name}@3x.png`));
          fs.copyFileSync(src, path.join(targetDir, `${icon.name}@2x.png`));
        }
      }
      return cfg;
    },
  ]);

  // iOS register copied alternate icon PNGs in Xcode project resources
  config = withXcodeProject(config, (cfg) => {
    const project = cfg.modResults;
    const projectName = cfg.modRequest.projectName || 'SoberOnly';
    const projectGroupKey = project.findPBXGroupKey({ name: projectName });
    const hasProjectGroup = Boolean(projectGroupKey);
    const groupKey = projectGroupKey || project.getFirstProject().firstProject.mainGroup;
    for (const icon of icons) {
      if (icon.isDefault) continue;
      for (const scale of ['@2x', '@3x']) {
        const relPath = resolveXcodeIconResourcePath(
          projectName,
          icon.name,
          scale,
          hasProjectGroup
        );
        if (typeof project.addResourceFile === 'function') {
          try {
            project.addResourceFile(relPath, { target: project.getFirstTarget().uuid }, groupKey);
          } catch {
            // Skip duplicate resource entries on repeated prebuilds
          }
        }
      }
    }
    return cfg;
  });

  // Android manifest activity aliases
  config = withAndroidManifest(config, (cfg) => {
    cfg.modResults = applyDiscreetIconsToAndroidManifest(cfg.modResults, icons);
    return cfg;
  });

  // Android copy mipmap PNGs during CNG prebuild
  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const projectRoot = cfg.modRequest.projectRoot;
      const resRoot = path.join(
        cfg.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'res',
        'mipmap-xxxhdpi'
      );
      fs.mkdirSync(resRoot, { recursive: true });
      for (const icon of icons) {
        if (!icon.androidIcon) continue;
        const src = path.resolve(projectRoot, icon.androidIcon);
        if (fs.existsSync(src)) {
          const resName = toAndroidResourceName(icon.name);
          fs.copyFileSync(src, path.join(resRoot, `${resName}.png`));
        }
      }
      // Ensure AndroidConfig helper reference remains valid
      if (AndroidConfig && AndroidConfig.Paths) {
        // No-op check
      }
      return cfg;
    },
  ]);

  return config;
}

module.exports = withDiscreetAppIcons;
module.exports.DEFAULT_ICONS = DEFAULT_ICONS;
module.exports.applyDiscreetIconsToInfoPlist = applyDiscreetIconsToInfoPlist;
module.exports.applyDiscreetIconsToAndroidManifest = applyDiscreetIconsToAndroidManifest;
module.exports.toAndroidResourceName = toAndroidResourceName;
module.exports.resolveXcodeIconResourcePath = resolveXcodeIconResourcePath;
