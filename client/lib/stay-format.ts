const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 0, maximumFractionDigits: 2 });
const calendar = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" });

export function formatInr(paise: number) {
  return rupees.format(paiseToRupees(paise));
}

export function paiseToRupees(paise: number) {
  return paise / 100;
}

export function rupeesToPaise(amount: number) {
  return Math.round(amount * 100);
}

export function formatStayDate(date: string) {
  return calendar.format(new Date(`${date}T00:00:00Z`));
}
