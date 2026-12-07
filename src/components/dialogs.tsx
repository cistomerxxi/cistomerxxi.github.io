import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type ConfirmOptions = {
  title: string;
  message?: string;
  confirmLabel?: string;
  destructive?: boolean;
};

type PromptOptions = {
  title: string;
  message?: string;
  label?: string;
  defaultValue?: string;
  confirmLabel?: string;
  inputType?: "text" | "password";
  minLength?: number;
};

type DialogApi = {
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
  prompt: (opts: PromptOptions) => Promise<string | null>;
};

type State =
  | { kind: "confirm"; opts: ConfirmOptions; resolve: (v: boolean) => void }
  | { kind: "prompt"; opts: PromptOptions; resolve: (v: string | null) => void }
  | null;

const DialogContext = createContext<DialogApi | null>(null);

export function DialogProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(null);

  const confirm = useCallback(
    (opts: ConfirmOptions) =>
      new Promise<boolean>((resolve) =>
        setState({ kind: "confirm", opts, resolve }),
      ),
    [],
  );
  const prompt = useCallback(
    (opts: PromptOptions) =>
      new Promise<string | null>((resolve) =>
        setState({ kind: "prompt", opts, resolve }),
      ),
    [],
  );
  const api = useMemo(() => ({ confirm, prompt }), [confirm, prompt]);

  return (
    <DialogContext.Provider value={api}>
      {children}
      {state && <DialogHost state={state} onDone={() => setState(null)} />}
    </DialogContext.Provider>
  );
}

function DialogHost({
  state,
  onDone,
}: {
  state: NonNullable<State>;
  onDone: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState(
    state.kind === "prompt" ? (state.opts.defaultValue ?? "") : "",
  );
  const [error, setError] = useState("");

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const finish = (ok: boolean) => {
    if (state.kind === "confirm") {
      state.resolve(ok);
    } else {
      state.resolve(ok ? value.trim() : null);
    }
    ref.current?.close();
    onDone();
  };

  const submit = () => {
    if (state.kind === "prompt") {
      const min = state.opts.minLength ?? 1;
      if (value.trim().length < min) {
        setError(
          min <= 1 ? "Wajib diisi." : `Minimal ${min} karakter.`,
        );
        return;
      }
    }
    finish(true);
  };

  const { opts } = state;
  const destructive = state.kind === "confirm" && state.opts.destructive;

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        finish(false);
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) finish(false);
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl border-0 bg-background p-0 text-foreground shadow-[10px_10px_24px_var(--neu-dark),-6px_-6px_18px_var(--neu-light)] backdrop:bg-black/40 backdrop:backdrop-blur-sm"
    >
      <form
        method="dialog"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex flex-col gap-4 p-5"
      >
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">{opts.title}</h2>
          {opts.message && (
            <p className="text-sm text-muted-foreground">{opts.message}</p>
          )}
        </div>

        {state.kind === "prompt" && (
          <div className="flex flex-col gap-1.5">
            {state.opts.label && (
              <label htmlFor="dialog-input" className="text-sm font-medium">
                {state.opts.label}
              </label>
            )}
            <Input
              id="dialog-input"
              autoFocus
              type={state.opts.inputType ?? "text"}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                setError("");
              }}
            />
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => finish(false)}>
            Batal
          </Button>
          <Button type="submit" variant={destructive ? "destructive" : "default"}>
            {opts.confirmLabel ?? (destructive ? "Hapus" : "Ya")}
          </Button>
        </div>
      </form>
    </dialog>
  );
}

/** Pengganti window.confirm dan window.prompt yang tampilannya mengikuti aplikasi. */
export function useDialogs() {
  const ctx = useContext(DialogContext);
  if (!ctx) throw new Error("useDialogs harus dipakai di dalam DialogProvider");
  return ctx;
}
