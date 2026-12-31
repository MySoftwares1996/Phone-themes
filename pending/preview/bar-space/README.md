# The empty space in the status bar (31 Dec)

The owner: "status bar is having more space, to fill this is there any option to fill. But those should usefull. Preview first", then "8 automatic", then "Also add few more options in the 8. automatic. Preview first".

- Chosen: **Automatic**. One thing at a time, the most important one: time to full (charging), the alarm (near), rain (coming), else the weather. A tap opens it, only where there is room, a switch for each in Settings.
- Asked with `more.cjs.txt`, waits for the owner's numbers: 1 next event, 2 missed call, 3 no internet, 4 phone hot, 5 earbuds low, 6 mobile data today, 7 steps (goal reached), 8 storage nearly full. Nothing is written yet, and it needs an APK.
- For the code: the front camera is in that empty middle (a screenshot does not show it), so it stands beside it: leftmost of the signs on the right (`StatusStripView.right`), else between the icons and the camera. With the owner's look there are 138 dp for all signs on the right;
  "48 min" makes them about a tenth smaller. The weather is read by JavaScript only while a widget is up (`weatherCache:c`), so the Android side has to fetch it itself.
