import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";
import { AlertCircle, ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn, money } from "../utils/format";

export function Button({
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className={cn("button", className)} {...props} />;
}
export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("card", className)} {...props} />;
}
export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "success" | "warning" | "danger";
}) {
  return <span className={`badge ${tone}`}>{children}</span>;
}
export function Spinner() {
  return (
    <div className="loading">
      <img
        className="loading-logo"
        src="/favicon.svg"
        alt=""
        aria-hidden="true"
      />
      Loading data…
    </div>
  );
}
export function ErrorState() {
  return (
    <div className="empty">
      <AlertCircle />
      <b>Something went wrong</b>
      <span>Please refresh and try again.</span>
    </div>
  );
}
export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <header className="page-header">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </header>
  );
}
export function Metric({
  label,
  value,
  delta,
  intent = "default",
  footer,
}: {
  label: string;
  value: string;
  delta?: string;
  intent?: "default" | "positive" | "negative";
  footer?: string;
}) {
  const up = !delta?.startsWith("-");
  return (
    <Card className="metric">
      <div className="metric-label">{label}</div>
      <div
        className={cn(
          "metric-value",
          intent === "positive" && "profit",
          intent === "negative" && "loss",
        )}
      >
        {value}
      </div>
      {delta && (
        <div className={cn("delta", up && "up")}>
          {up ? <ArrowUpRight /> : <ArrowDownRight />}
          {delta} <span>vs last month</span>
        </div>
      )}
      {footer && <div className="metric-footer">{footer}</div>}
    </Card>
  );
}
export function Margin({ value }: { value: number }) {
  return (
    <span className={cn("margin", value >= 40 && "high", value < 30 && "low")}>
      {value.toFixed(1)}%
    </span>
  );
}
export function MoneyCell({
  value,
  strong = false,
}: {
  value: number;
  strong?: boolean;
}) {
  return <span className={strong ? "strong" : ""}>{money(value)}</span>;
}
