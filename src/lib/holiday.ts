/** Georgian holiday season: late November through January 7. */
export function isHolidaySeason(date = new Date()) {
  const month = date.getMonth();
  const day = date.getDate();
  return (month === 10 && day >= 25) || (month === 11 && day >= 1) || (month === 0 && day <= 7);
}
