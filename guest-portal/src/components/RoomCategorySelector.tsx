'use client';

import { ROOM_CATEGORIES } from '@/lib/booking-constants';

interface RoomCategorySelectorProps {
  selectedCategory: string;
  selectedRooms: string[];
  onChange: (category: string, rooms: string[]) => void;
}

export default function RoomCategorySelector({
  selectedCategory,
  selectedRooms,
  onChange,
}: RoomCategorySelectorProps) {
  const handleSelectCategory = (categoryId: string) => {
    const found = ROOM_CATEGORIES.find((c) => c.id === categoryId);
    if (!found) {
      onChange(categoryId, []);
      return;
    }
    // Auto-select single-room categories (Lake View -> Dhyana, Entire Property -> Whole Property)
    if (found.rooms.length === 1) {
      onChange(categoryId, [found.rooms[0]]);
    } else {
      // Keep only rooms belonging to this category if switching, or keep existing multi-category selection
      const validInCat = selectedRooms.filter((r) => (found.rooms as readonly string[]).includes(r));
      onChange(categoryId, validInCat);
    }
  };

  const toggleRoom = (categoryId: string, room: string) => {
    if (room === 'Whole Property') {
      const nextRooms = selectedRooms.includes('Whole Property') ? [] : ['Whole Property'];
      onChange(nextRooms.length ? 'Entire Property' : '', nextRooms);
      return;
    }

    const withoutWhole = selectedRooms.filter((r) => r !== 'Whole Property');
    const nextRooms = withoutWhole.includes(room)
      ? withoutWhole.filter((r) => r !== room)
      : [...withoutWhole, room];

    // Derive categories covered by selected rooms, defaulting to the clicked category
    const activeCategories = ROOM_CATEGORIES.filter((cat) =>
      cat.rooms.some((r) => nextRooms.includes(r)),
    ).map((cat) => cat.id);

    const nextCategory =
      activeCategories.length > 0 ? activeCategories.join(', ') : categoryId;

    onChange(nextCategory, nextRooms);
  };

  return (
    <div className="space-y-4">
      {/* Primary Room Category Dropdown */}
      <div>
        <select
          value={
            ROOM_CATEGORIES.some((c) => c.id === selectedCategory)
              ? selectedCategory
              : selectedCategory.split(', ')[0] || ''
          }
          onChange={(e) => handleSelectCategory(e.target.value)}
          className="w-full px-4 py-3.5 bg-background-alt border border-surface rounded-xl text-foreground focus:outline-none focus:border-gold transition-colors text-sm"
        >
          <option value="" disabled>
            Select Room Category
          </option>
          {ROOM_CATEGORIES.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.label} ({cat.rooms.join(', ')})
            </option>
          ))}
        </select>
      </div>

      {/* Existing Room Categories & Individual Room Pills (matching previous branch UI) */}
      <div className="space-y-3">
        <p className="text-[11px] text-foreground-muted">
          Select specific room(s) within your category (optional if room assignment is pending):
        </p>
        {ROOM_CATEGORIES.map((category) => {
          const isCatActive = selectedCategory.includes(category.id);
          return (
            <div
              key={category.id}
              className={`rounded-2xl border transition-colors overflow-hidden ${
                isCatActive
                  ? 'border-gold/40 bg-background-alt/80'
                  : 'border-surface bg-background-alt/50'
              }`}
            >
              <div className="px-4 py-2 bg-surface/40 border-b border-surface flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground tracking-wide uppercase">
                  {category.label}
                </span>
                {isCatActive && (
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-gold">
                    Selected Category
                  </span>
                )}
              </div>
              <div className="p-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
                {category.rooms.map((room) => {
                  const isSelected = selectedRooms.includes(room);
                  return (
                    <button
                      key={room}
                      type="button"
                      onClick={() => toggleRoom(category.id, room)}
                      className={`relative px-3 py-2.5 rounded-xl text-sm font-medium text-left border-2 transition-all duration-200 ${
                        isSelected
                          ? 'border-gold bg-gold/10 text-foreground shadow-sm'
                          : 'border-surface hover:border-surface-hover text-foreground-muted hover:text-foreground'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className={`w-4 h-4 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-all ${
                            isSelected
                              ? 'border-gold bg-gold'
                              : 'border-surface-hover bg-transparent'
                          }`}
                        >
                          {isSelected && (
                            <svg
                              className="w-3 h-3 text-background"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={3}
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M5 13l4 4L19 7"
                              />
                            </svg>
                          )}
                        </span>
                        <span className="truncate">{room}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
