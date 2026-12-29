# App icon

The Stemma icon is an integral sign on a blue gradient. The integral sign is
historically a long S, so it also stands for the S in Stemma.

| File | Used for |
| --- | --- |
| `AppIcon.icon/` | Icon Composer bundle. macOS 26 and later render it with Liquid Glass, including the dark, tinted, and clear appearances. |
| `../icon.icns` | Fallback for macOS 15 and earlier. Contains 16 to 1024 px. |
| `../icon.png` | 1024 px render of the fallback icon, for Linux and anywhere a plain image is needed. |
| `../icon-win.png` | Windows executable and window icon. A tighter crop keeps the tile close in size to its taskbar neighbors. |
| `source/icon.svg` | Source of the fallback icon: an 824 px rounded square centered on a 1024 px canvas, with the standard shadow. |
| `source/icon-small.svg` | Same, with a heavier glyph. Used for the 16 and 32 px renditions. |

`npm run package` uses these files (see `electron-builder.yml`). On macOS,
electron-builder compiles `AppIcon.icon` with `actool` into `Assets.car` and
sets `CFBundleIconName`; `scripts/after-pack.cjs` then replaces the 256 px
icns that electron-builder derives from it with the full-size
`../icon.icns`. When the app runs from its sources, the main process shows
`../icon.png` in the macOS Dock and Linux windows, and `../icon-win.png` in
the Windows taskbar.

## Colors

| | Light | Dark |
| --- | --- | --- |
| Background, top to bottom | `#5289F0` to `#2A52B4` | `#262D45` to `#10131C` |
| Glyph | `#FFFFFF` | `#8FB3FF` |

## The Icon Composer bundle

`AppIcon.icon/icon.json` was written by hand. It has one glass layer
(`Assets/integral.svg`) over a gradient fill, with a dark specialization for
both. You can open the bundle in Icon Composer (Xcode > Open Developer Tool >
Icon Composer) to adjust it.

Apple does not document the format, and both `actool` and `ictool` silently
ignore keys they do not know, so check the result after editing the JSON by
hand.

### Compiling

Compiling needs full Xcode 26 or later. The Command Line Tools alone are not
enough. Checked with Xcode 27.2:

```sh
xcrun actool build/icons/AppIcon.icon \
  --compile <output-dir> \
  --app-icon AppIcon \
  --include-all-app-icons \
  --platform macosx \
  --target-device mac \
  --minimum-deployment-target 11.0 \
  --output-partial-info-plist <output-dir>/partial.plist \
  --output-format human-readable-text --notices --warnings --errors
```

This writes `Assets.car` and `AppIcon.icns`. `actool` can exit with status 0
even when it fails, so check that both files exist.

To use the result in the packaged app:

1. Copy `Assets.car` into `Contents/Resources`.
2. Set `CFBundleIconName` to `AppIcon` in `Info.plist`. The name must match the
   bundle name and the `--app-icon` value.
3. Keep `CFBundleIconFile` pointing at `build/icon.icns`, so that macOS 15 and
   earlier still get an icon. Do not use the `AppIcon.icns` that `actool`
   writes for this. It only goes up to 256 px.

### Previewing

`ictool` ships inside Icon Composer and renders the bundle to PNG:

```sh
"/Applications/Xcode.app/Contents/Applications/Icon Composer.app/Contents/Executables/ictool" \
  build/icons/AppIcon.icon --export-image --output-file preview.png \
  --platform macOS --rendition Default --width 1024 --height 1024 --scale 1
```

The renditions are `Default`, `Dark`, `TintedLight`, `TintedDark`,
`ClearLight`, and `ClearDark`.

## Rebuilding the fallback icon

Render `source/icon-small.svg` at 16 and 32 px and `source/icon.svg` at 64,
128, 256, 512, and 1024 px, then pack the PNGs into `icon.icns`, for example
with `iconutil`.

For Windows, crop 72 px from each side of the 1024 px PNG. This leaves
28 px around the 824 px tile, including room for its shadow. From the
repository root, run ImageMagick after updating the fallback PNG.

```sh
magick build/icon.png -crop 880x880+72+72 +repage -strip build/icon-win.png
```
