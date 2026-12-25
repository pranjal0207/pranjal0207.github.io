const dateOptions = {
  locale: "en-GB",
  options: {
    month: "short",
    year: "numeric",
    timeZone: "UTC", // date-only strings parse as UTC; without this a local build shifts them back a month
  }
};

const dateFormat = new Intl.DateTimeFormat(
  dateOptions.locale, 
  dateOptions.options as Intl.DateTimeFormatOptions
);

export function getFormattedDate(
  date: string | number | Date,
  options?: Intl.DateTimeFormatOptions,
) {
  if (typeof options !== "undefined") {
    return new Date(date).toLocaleDateString(dateOptions.locale, {
      ...(dateOptions.options as Intl.DateTimeFormatOptions),
      ...options,
    });
  }

  return dateFormat.format(new Date(date));
}
