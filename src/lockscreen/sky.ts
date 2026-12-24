/** "Living sky": the background follows the time of day, and greys over when the weather does. */
export function skyColours(hour: number, code?: number): [string, string] {
  const time = hour >= 5 && hour < 8 ? 'dawn' : hour >= 8 && hour < 17 ? 'day' : hour >= 17 && hour < 20 ? 'dusk' : 'night';
  // Open-Meteo's codes: 0 to 2 are clear or partly cloudy, 3 and above overcast, fog, rain, snow or storm.
  const grey = code !== undefined && code >= 3;
  const clear = {
    dawn: ['#6A4C93', '#E8865C'],
    day: ['#1565C0', '#4FA3E3'],
    dusk: ['#3A2A6A', '#C2557A'],
    night: ['#0B1030', '#32327A'],
  } as const;
  const dull = {
    dawn: ['#4B4A63', '#9A7F7A'],
    day: ['#41566B', '#7C93A6'],
    dusk: ['#343249', '#7A5C72'],
    night: ['#0E1118', '#2B3040'],
  } as const;
  const [top, bottom] = (grey ? dull : clear)[time];
  return [top, bottom];
}
