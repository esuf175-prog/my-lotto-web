import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface User {
  id: string;
  username: string;
  role: string;
}

export interface Round {
  id: string;
  round_date: string;
  status: 'open' | 'closed';
  created_at: number;
}

interface AppState {
  user: User | null;
  currentRound: Round | null;
  setUser: (user: User | null) => void;
  setCurrentRound: (round: Round | null) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      user: null,
      currentRound: null,
      setUser: (user) => set({ user }),
      setCurrentRound: (currentRound) => set({ currentRound }),
    }),
    { name: 'lotto-app-state' }
  )
);
