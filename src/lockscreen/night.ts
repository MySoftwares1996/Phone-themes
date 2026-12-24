/** Night mode's hours: 10 in the evening to 6 in the morning. */
export const isNight = (now: Date) => now.getHours() >= 22 || now.getHours() < 6;
