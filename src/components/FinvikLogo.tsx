interface FinvikLogoProps {
  size?: number | string;
  className?: string;
  showText?: boolean;
}

export function FinvikLogo({
  size = 36,
  className = '',
  showText = false,
}: FinvikLogoProps) {
  const px = typeof size === 'number' ? size : undefined;

  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      <img
        src="/favicon.svg"
        alt=""
        width={px}
        height={px}
        style={px ? undefined : { width: size, height: size }}
        className="shrink-0 rounded-[22%] transition-transform duration-200 hover:scale-105"
        draggable={false}
      />

      {showText && (
        <div>
          <p className="font-bold text-app-fg text-sm tracking-tight leading-tight">FinVik</p>
          <p className="text-[hsl(215,20%,45%)] text-xs font-medium">Personal Finance</p>
        </div>
      )}
    </div>
  );
}
