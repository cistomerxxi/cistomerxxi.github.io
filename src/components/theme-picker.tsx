import { useState } from "react";
import { Palette } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/sheet";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  DAFTAR_MODE,
  DAFTAR_TEMA,
  useTampilan,
  type Mode,
  type Tema,
} from "@/lib/theme";

/** Tombol palet di header yang membuka lembar pilihan tema dan mode terang/gelap. */
export function ThemePicker() {
  const [open, setOpen] = useState(false);
  const { tema, mode, setTema, setMode } = useTampilan();

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Ubah tampilan"
        onClick={() => setOpen(true)}
      >
        <Palette />
      </Button>

      <Sheet open={open} onClose={() => setOpen(false)} title="Tampilan">
        <div className="flex flex-col gap-6 pb-2 pt-1">
          <section className="flex flex-col gap-3">
            <h3 className="text-sm font-medium">Tema</h3>
            <ToggleGroup
              type="single"
              aria-label="Tema"
              className="grid-cols-2 gap-3 p-1 sm:grid-cols-2"
              value={tema}
              onValueChange={(v) => {
                if (v) setTema(v as Tema);
              }}
            >
              {DAFTAR_TEMA.map((t) => (
                <ToggleGroupItem
                  key={t.key}
                  value={t.key}
                  className="h-auto flex-col gap-1.5 py-3 sm:h-auto"
                >
                  <span className="flex items-center gap-1.5" aria-hidden>
                    <span
                      className="size-4 rounded-full"
                      style={{ background: t.warna[0], boxShadow: "inset 0 0 0 1px rgb(0 0 0 / 0.12)" }}
                    />
                    <span
                      className="size-4 rounded-full"
                      style={{ background: t.warna[1] }}
                    />
                  </span>
                  <span>{t.label}</span>
                  <span className="text-xs font-normal text-muted-foreground">
                    {t.ket}
                  </span>
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </section>

          <section className="flex flex-col gap-3">
            <h3 className="text-sm font-medium">Mode warna</h3>
            <ToggleGroup
              type="single"
              aria-label="Mode warna"
              className="grid-cols-3 gap-3 p-1 sm:grid-cols-3"
              value={mode}
              onValueChange={(v) => {
                if (v) setMode(v as Mode);
              }}
            >
              {DAFTAR_MODE.map((m) => (
                <ToggleGroupItem key={m.key} value={m.key} className="px-1">
                  {m.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <p className="text-xs text-muted-foreground">
              Pilihan disimpan di perangkat ini. Otomatis mengikuti pengaturan gelap atau
              terang di HP atau komputer.
            </p>
          </section>
        </div>
      </Sheet>
    </>
  );
}
