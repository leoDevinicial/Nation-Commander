import { create } from 'zustand';

const KEY = 'nc.epoca.jornal';
const saved = (): boolean => {
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch {
    return true;
  }
};

/** Jornal da Grande Guerra: arquivo aberto e se o jogador quer ver as edições novas. */
export const usePaperStore = create<{ open: boolean; notify: boolean; setOpen: (open: boolean) => void; setNotify: (notify: boolean) => void }>((set) => ({
  open: false,
  notify: saved(),
  setOpen: (open) => set({ open }),
  setNotify: (notify) => {
    set({ notify });
    try {
      localStorage.setItem(KEY, notify ? '1' : '0');
    } catch {
      /* sem armazenamento, vale só nesta aba */
    }
  },
}));
