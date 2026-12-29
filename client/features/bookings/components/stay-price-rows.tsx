import { formatInr } from "../../../lib/stay-format.ts";

export function StayPriceRows({ nightlyRatePaise, price, totalLabel = "Total" }: {
  nightlyRatePaise: number;
  price: { nights: number; totalPaise: number } | null;
  totalLabel?: string;
}) {
  const nightLabel = price ? ` · ${price.nights} ${price.nights === 1 ? "night" : "nights"}` : "";
  return <>
    <div className="flex justify-between gap-4"><dt>Nightly rate</dt><dd>{formatInr(nightlyRatePaise)}</dd></div>
    <div className="flex justify-between gap-4 font-semibold">
      <dt>{totalLabel}{nightLabel}</dt>
      <dd>{price ? formatInr(price.totalPaise) : "Select dates"}</dd>
    </div>
  </>;
}
