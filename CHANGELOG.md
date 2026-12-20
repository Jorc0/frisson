# Changelog

## 0.8.5

- Works with YouTube's miniplayer: switching to it (I) no longer turns the effect off, and Q keeps working there, also when it moves on to the next video.

## 0.8.4

- New short description in the browser and the stores, in all 11 languages: hear your songs the way you remember them.
## 0.8.3

- Automatic Q no longer makes the music stop for a moment when it switches on: the small delay it needs now comes in gently over 10 seconds, too slow to hear.

## 0.8.2

- New experimental setting, off by default: **Automatic Q at the drop**. In songs (YouTube Music, or videos in the Music category), the effect comes in by itself when the music calms down and the original comes back right at the drop. While it is on, the sound runs about 0.1 s late so the drop can be heard coming.
- The visualizer can be in colour or in greys (Settings → «In color»).
- «Warp» in *Vinyl* swings the pitch about twice as much, so it is actually audible.
- Firefox: a signed `.xpi` in each GitHub release that installs for good and updates itself. Copies that can't update themselves (an unzipped folder in Chrome, a temporary add-on) show an «Update» button when there is a new version; they ask GitHub once a day.
- Settings drawer, tidier: no visible scrollbars (it still scrolls, also with the keyboard), Small / Normal / Large as a proper choice, options that wrap whole instead of mid-word, help texts lined up under their option, and a heading for the last group.
- Known issue: with McAfee WebAdvisor on, some people see no round button and no effect (Brave). Turning WebAdvisor off brings Frisson back.

## 0.8.1

- The new dark colour for *Device* is now simply called «Executive».

## 0.8.0

- New effect «Your own», in its own group: four controls (bass, brightness, grit, wobble) to shape the sound yourself. Even fully open it still sounds like a device, so Q always makes a difference, and its volume adjusts itself.
- Two new colours for *Device*: Bubblegum and Executive.
- The bass and treble cuts no longer add a small bump just before the cut (about 2–3 dB), so every effect sounds a little cleaner there. The line in the panel shows it too.
- Settings open in a drawer beside the panel instead of replacing it, so the effects stay in view. The gear at the top opens it in every design.
- Palette button at the top: switch design (and, in Device, its colour) without going into settings.
- What's new and About, in the same drawer. After an update, a discreet «New» pill appears next to the name until you look.
- On the YouTube page the panel can go in any corner (it opens towards the centre) or anywhere: drag the round button or the panel's top. Pull its free corner to resize it (double-click: usual size), or pick Small, Normal or Large. Settings → Place on YouTube.
- Shorter texts in the panel.
- Accessibility:
  - Screen readers hear what is playing only when it changes, and slider values with their units.
  - Knobs also turn with a click: top half up, bottom half down.
  - New setting to turn off the Q key.
  - Focus no longer gets lost when closing the panel, the effect list in *Curve* or after changing design from settings.
  - The panel closes when you Tab out of it to YouTube, unless it is pinned.
  - In a narrow window or at high zoom, the settings drawer opens over the panel instead of off-screen.
  - Better contrast for faint texts.
  - With «more contrast» set in the system, effect names show clean.
  - Moving decorations stop after a few seconds.

## 0.7.1

- Needs Firefox 140 or later (it was 128). Firefox 140 is the first that reads the line where Frisson declares it collects no data.

## 0.7.0

- New panel, like a small device: a key with a drawing for each effect, knobs for its controls, and a screen that is itself the switch button. On the screen, a line shows which part of the sound the effect lets through (bass to treble), and the hair stands up when the original comes back.
- Clear «With effect | Original» switch, and the settings in their own tab.
- Three colour themes for it: aluminum, graphite and walnut (Settings).
- Settings → Design: keep the new panel, go back to the classic one (each effect written the way it sounds), or try *Curve* (a graph of what the effect takes away) or *Pedal* (a guitar pedal).
- The panel on the YouTube page grows out of the round button and shrinks back into it when closed. A pin keeps it open when you click outside.
- «Keep the effect when YouTube autoplays the next video» no longer carries the effect into a video you pick by hand right after one ends.

## 0.6.2

- The visualizer shows while you use Frisson: it appears with the effect and fades out a few seconds after the original comes back. Videos where you never press Q are left alone (Frisson no longer takes over their audio just to draw).
- New options: visualizer also without the effect (always on, as before), and visualizer only on YouTube Music.

## 0.6.1

- Works in Chrome, Edge and Brave (version 121 or later) as well as Firefox: the same package for all of them.
- Q also switches while the Frisson panel is in front.
- Thinner scrollbar in the panel.

## 0.6.0

- New name: **Frisson**.
- New panel: each effect name looks the way it sounds, and a row of hair stands up when the sound opens.
- Translated into Spanish, Portuguese (Brazil), French, German, Italian, Russian, Hindi, Japanese, Korean and Simplified Chinese. The panel follows the browser language.
- New option, off by default: keep the effect on when YouTube autoplays the next video. Picking another video by hand still starts in full quality.
- New icon, without YouTube colours.

## 0.5.0

- Switching is by hand only: the automatic mode that looked for drops is gone.
- 15 effects in three groups (through a device, far away or through something, from another era), each with its own sliders.
- Visualizer over the video (bars, mountain or circle), grey with the effect and in colour when the sound opens.

## 0.4.0

- Sliders for each sound, named after real things (wall thickness, distance, depth…).
- Round button on the YouTube page that opens the panel over the video.
- Room echo, radio static and swell for the underwater effect.

## 0.3.0

- Automatic mode that found the drops by itself (removed in 0.5).

## 0.2.0

- The panel asks for permission to work on YouTube.

## 0.1.0

- First version: low and original quality on YouTube, switching with no cut.
