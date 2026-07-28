'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';

const ROOM_CATEGORIES = [
  {
    label: '🌊 Lake View',
    rooms: ['Dhyana'],
  },
  {
    label: '🌿 Garden View Rooms',
    rooms: ['Varada', 'Abhaya', 'Dharmachakra', 'Varda', 'Vitarka'],
  },
  {
    label: '🏕 Tent Stay',
    rooms: ['Ananda', 'Anjali', 'Karana', 'Shanti'],
  },
  {
    label: '🏡 Entire Property',
    rooms: ['Whole Property'],
  },
];

export default function HomePage() {
  const [selectedRooms, setSelectedRooms] = useState<string[]>([]);
  const [guestName, setGuestName] = useState('');
  const [isNavigating, setIsNavigating] = useState(false);
  const router = useRouter();

  const toggleRoom = (room: string) => {
    setSelectedRooms(prev => {
      // If "Whole Property" is being selected, clear all others
      if (room === 'Whole Property') {
        return prev.includes('Whole Property') ? [] : ['Whole Property'];
      }
      // If selecting a room while "Whole Property" is selected, remove it
      const withoutWhole = prev.filter(r => r !== 'Whole Property');
      if (withoutWhole.includes(room)) {
        return withoutWhole.filter(r => r !== room);
      }
      return [...withoutWhole, room];
    });
  };

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmedGuest = guestName.trim();
    if (selectedRooms.length === 0 || !trimmedGuest) return;
    
    // Use the first room as the entry path, but store all rooms
    const primaryRoom = selectedRooms[0].toLowerCase();
    
    // Save guest name and selected rooms for the portal to pick up
    localStorage.setItem(`guestName_${primaryRoom}`, trimmedGuest);
    localStorage.setItem(`pending_room_names_${primaryRoom}`, JSON.stringify(selectedRooms));
    
    setIsNavigating(true);
    router.push(`/r/${encodeURIComponent(primaryRoom)}`);
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-4">
      <div className="glass-panel rounded-3xl p-6 sm:p-12 w-full max-w-xl animate-fade-in my-8">
        {/* Branding */}
        <div className="text-center mb-8">
          <div className="flex justify-center mb-6">
            <img src="/logo.png" alt="Buddha Village Logo" className="h-20 w-auto object-contain animate-pulse-glow" onError={(e) => (e.currentTarget.style.display = 'none')} />
          </div>
          <p className="text-foreground-muted text-sm leading-relaxed max-w-sm mx-auto">
            Welcome to your sanctuary of serenity. Select your room(s) to
            access your personal guest portal.
          </p>
        </div>

        {/* Room Input Form */}
        <form onSubmit={handleSubmit} className="space-y-8">
          <div>
            <label
              htmlFor="guest-name"
              className="block text-xs font-medium text-foreground-muted uppercase tracking-widest mb-2"
            >
              Guest Name
            </label>
            <input
              id="guest-name"
              type="text"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="e.g. John Doe"
              autoComplete="name"
              className="w-full px-4 py-3.5 bg-background-alt border border-surface rounded-2xl text-center text-xl font-display tracking-wider text-foreground placeholder:text-foreground-muted/50 focus:outline-none focus:ring-2 focus:ring-gold/50 focus:border-gold transition-all duration-300"
            />
          </div>

          <div>
            <label
              className="block text-xs font-medium text-foreground-muted uppercase tracking-widest mb-4"
            >
              Select Your Room(s)
            </label>
            <div className="space-y-4">
              {ROOM_CATEGORIES.map((category) => (
                <div key={category.label} className="rounded-2xl border border-surface bg-background-alt/50 overflow-hidden">
                  <div className="px-4 py-2 bg-surface/40 border-b border-surface">
                    <h3 className="text-xs font-semibold text-foreground tracking-wide uppercase">{category.label}</h3>
                  </div>
                  <div className="p-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {category.rooms.map((room) => {
                      const isSelected = selectedRooms.includes(room);
                      return (
                        <button
                          key={room}
                          type="button"
                          onClick={() => toggleRoom(room)}
                          className={`
                            relative px-3 py-2.5 rounded-xl text-sm font-medium text-left
                            border-2 transition-all duration-200
                            ${isSelected
                              ? 'border-gold bg-gold/10 text-foreground shadow-sm'
                              : 'border-surface hover:border-surface-hover text-foreground-muted hover:text-foreground'
                            }
                          `}
                        >
                          <span className="flex items-center gap-2">
                            <span className={`
                              w-4 h-4 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-all
                              ${isSelected ? 'border-gold bg-gold' : 'border-surface-hover bg-transparent'}
                            `}>
                              {isSelected && (
                                <svg className="w-3 h-3 text-background" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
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
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={selectedRooms.length === 0 || !guestName.trim() || isNavigating}
            className="w-full py-4 rounded-2xl font-medium text-sm tracking-wide transition-all duration-300 disabled:opacity-40 disabled:cursor-not-allowed bg-foreground text-background hover:bg-foreground-muted active:scale-[0.98] shadow-lg"
          >
            {isNavigating ? (
              <span className="flex items-center justify-center gap-2">
                <span className="w-4 h-4 border-2 border-background/30 border-t-background rounded-full animate-spin" />
                Entering…
              </span>
            ) : (
              'Enter Guest Portal'
            )}
          </button>
        </form>

        {/* Demo Link */}
        <div className="mt-8 text-center">
          <button
            onClick={() => {
              setIsNavigating(true);
              router.push('/r/101');
            }}
            className="text-xs text-gold hover:text-gold-dark transition-colors duration-200 underline underline-offset-4 decoration-gold/30 hover:decoration-gold-dark/50"
          >
            Try demo room → 101
          </button>
        </div>

        {/* Footer Tagline */}
        <p className="mt-8 text-center text-[10px] text-foreground-muted/50 uppercase tracking-[0.2em]">
          Love · Live · Live
        </p>
      </div>
    </main>
  );
}
