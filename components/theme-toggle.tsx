import { cookies } from "next/headers";
import { Icon } from "@/components/icons";
import { toggleTheme } from "@/lib/theme-actions";

export async function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const jar = await cookies();
  const theme = jar.get("at_theme")?.value === "light" ? "light" : "dark";
  return (
    <form action={toggleTheme.bind(null, theme)}>
      <button
        type="submit"
        className={compact ? "btn btn-ghost btn-sm" : "btn btn-ghost"}
        aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
        title={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
      >
        <Icon name={theme === "light" ? "moon" : "sun"} size={16} />
        {!compact && <span className="text-[12px]">{theme === "light" ? "Dark" : "Light"}</span>}
      </button>
    </form>
  );
}
