import { StateCreator } from 'zustand';
import { getDb } from '../../db/schema';
import type { Category } from '../types';
import type { AppStore } from '../useStore';
import { BackupSettingsRepository } from '../../features/backup/backup-settings.repository';

export interface CategoriesSlice {
  categories: Category[];
  addCategory: (category: Category) => void;
  editCategory: (category: Category) => void;
  deleteCategory: (id: string) => void;
  archiveCategory: (id: string) => void;
  unarchiveCategory: (id: string) => void;
  updateCategoriesOrder: (categories: Category[]) => void;
}

export const createCategoriesSlice: StateCreator<
  AppStore,
  [],
  [],
  CategoriesSlice
> = (set) => ({
  categories: [],

  addCategory: (category) => {
    const db = getDb();
    const maxOrder = db.getFirstSync<{ maxOrder: number }>(
      'SELECT MAX(displayOrder) as maxOrder FROM categories',
    );
    const displayOrder = (maxOrder?.maxOrder || 0) + 1;

    db.runSync(
      'INSERT INTO categories (id, name, type, icon, color, displayOrder) VALUES (?, ?, ?, ?, ?, ?)',
      [
        category.id ?? null,
        category.name ?? null,
        category.type ?? null,
        category.icon ?? null,
        category.color ?? null,
        displayOrder,
      ],
    );
    set((state) => ({
      categories: [
        ...state.categories,
        {
          ...category,
          displayOrder: displayOrder,
          isArchived: Boolean(category.isArchived),
        },
      ],
    }));
    BackupSettingsRepository.markPendingChanges();
  },

  editCategory: (category) => {
    const db = getDb();
    db.runSync(
      'UPDATE categories SET name = ?, type = ?, icon = ?, color = ? WHERE id = ?',
      [
        category.name ?? null,
        category.type ?? null,
        category.icon ?? null,
        category.color ?? null,
        category.id ?? null,
      ],
    );
    set((state) => ({
      categories: state.categories.map((c) =>
        c.id === category.id
          ? {
              ...category,
              displayOrder: c.displayOrder,
              isArchived: Boolean(c.isArchived),
            }
          : c,
      ),
    }));
    BackupSettingsRepository.markPendingChanges();
  },

  deleteCategory: (id) => {
    const db = getDb();
    db.runSync('DELETE FROM categories WHERE id = ?', [id ?? null]);
    set((state) => ({
      categories: state.categories.filter((c) => c.id !== id),
    }));
    BackupSettingsRepository.markPendingChanges();
  },

  archiveCategory: (id) => {
    const db = getDb();
    db.runSync('UPDATE categories SET isArchived = 1 WHERE id = ?', [id]);
    set((state) => ({
      categories: state.categories.map((c) =>
        c.id === id ? { ...c, isArchived: true } : c,
      ),
    }));
    BackupSettingsRepository.markPendingChanges();
  },

  unarchiveCategory: (id) => {
    const db = getDb();
    db.runSync('UPDATE categories SET isArchived = 0 WHERE id = ?', [id]);
    set((state) => ({
      categories: state.categories.map((c) =>
        c.id === id ? { ...c, isArchived: false } : c,
      ),
    }));
    BackupSettingsRepository.markPendingChanges();
  },

  updateCategoriesOrder: (categories) => {
    const db = getDb();
    db.withTransactionSync(() => {
      categories.forEach((cat, index) => {
        db.runSync('UPDATE categories SET displayOrder = ? WHERE id = ?', [
          index,
          cat.id,
        ]);
        cat.displayOrder = index;
      });
    });
    set({ categories: [...categories] });
    BackupSettingsRepository.markPendingChanges();
  },
});
