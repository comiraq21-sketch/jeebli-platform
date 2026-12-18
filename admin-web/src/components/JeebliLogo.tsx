interface JeebliLogoProps {
  variant?: "dark" | "light";
  size?: "sm" | "md" | "lg";
}

export function JeebliLogo({ variant = "dark", size = "md" }: JeebliLogoProps) {
  const widthMap = {
    sm: 172,
    md: 195,
    lg: 240,
  };

  const filterStyle =
    variant === "dark"
      ? "drop-shadow(0 4px 14px rgba(255, 199, 0, 0.25))"
      : "drop-shadow(0 4px 10px rgba(13, 27, 62, 0.14))";

  return (
    <div
      className="jeebli-logo"
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <img
        src="/jeebli-logo.png"
        alt="جيبلي | JEEBLI"
        style={{
          width: `${widthMap[size]}px`,
          maxWidth: "100%",
          height: "auto",
          objectFit: "contain",
          display: "block",
          filter: filterStyle,
        }}
      />
    </div>
  );
}
