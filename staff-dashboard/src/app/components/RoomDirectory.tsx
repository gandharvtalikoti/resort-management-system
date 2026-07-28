import React, { useState } from 'react';
import { TaskItem } from '@/lib/types';
import TaskCard from './TaskCard';
import { checkoutRoom } from '@/lib/api';

interface RoomDirectoryProps {
  tasks: TaskItem[];
  onUpdateStatus: (id: string, type: 'order' | 'ticket', status: string, assignee?: string) => Promise<void>;
  newTaskIds: Set<string>;
  activeSessions?: any[];
}

export default function RoomDirectory({ tasks, onUpdateStatus, newTaskIds, activeSessions = [] }: RoomDirectoryProps) {
  // Group tasks by roomNames
  const rooms = React.useMemo(() => {
    const grouped: Record<string, TaskItem[]> = {};
    tasks.forEach(task => {
      // Exclude completed or cancelled tasks from active room tab
      if (task.status === 'completed' || task.status === 'cancelled') return;
      const key = (task.roomNames || []).join(', ');
      if (!key) return;
      if (!grouped[key]) {
        grouped[key] = [];
      }
      grouped[key].push(task);
    });
    return grouped;
  }, [tasks]);

  const activeRooms = React.useMemo(() => {
    const active = new Set<string>();
    activeSessions.forEach(session => {
      if (session.room_names) {
        active.add(session.room_names.join(', '));
      }
    });
    Object.keys(rooms).forEach(roomKey => active.add(roomKey));
    return Array.from(active).sort();
  }, [activeSessions, rooms]);

  if (activeRooms.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-foreground-muted">
        <span className="text-4xl mb-4">🏨</span>
        <h3 className="text-xl font-display font-medium text-foreground mb-2">No Active Rooms</h3>
        <p className="max-w-sm mx-auto">There are no active orders or service requests at the moment.</p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {activeRooms.map(roomKey => {
        const roomTasks = rooms[roomKey] || [];
        const entryRoomId = roomKey.split(',')[0].trim();
        const session = activeSessions.find(s => s.room_names && s.room_names.join(', ') === roomKey);
        const totalPendingValue = roomTasks.reduce((sum, task) => {
          if (task.type === 'order' && 'total' in task.raw) {
            return sum + (task.raw.total || 0);
          }
          return sum;
        }, 0);

        return (
          <div key={roomKey} className="glass-panel-heavy rounded-3xl p-6 border border-surface shadow-sm">
            <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 border-b border-surface pb-4 gap-4">
              <div className="flex items-start gap-4">
                <span className="w-12 h-12 rounded-full bg-gold/20 text-gold-dark flex items-center justify-center font-bold font-display text-xl flex-shrink-0 mt-1">
                  {entryRoomId.substring(0, 2).toUpperCase()}
                </span>
                <div>
                  <div className="flex flex-col gap-1">
                    {(() => {
                      const guestName = session?.guest_name || (roomTasks.length > 0 ? roomTasks[0].guestName : null);
                      return guestName ? (
                        <h3 className="font-semibold text-xl text-gold">{guestName}</h3>
                      ) : (
                        <h3 className="font-semibold text-xl text-gold">Guest</h3>
                      );
                    })()}
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {roomKey.split(',').map((room, i) => (
                        <span key={i} className="text-xs font-medium text-foreground bg-surface px-2.5 py-1 rounded-md border border-surface-hover">
                          {room.trim()}
                        </span>
                      ))}
                    </div>
                  </div>
                  <p className="text-xs text-foreground-muted mt-2">{roomTasks.length} active request{roomTasks.length !== 1 && 's'}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-[10px] uppercase tracking-widest text-foreground-muted mb-1">Active Tab</p>
                <p className="text-xl font-display font-medium text-gold-dark mb-2">₹{totalPendingValue.toFixed(2)}</p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    onClick={async () => {
                      if (confirm(`Are you sure you want to checkout guest from ${roomKey}? This will log them out of the portal.`)) {
                        try {
                          await checkoutRoom(entryRoomId);
                          alert(`Checked out successfully.`);
                          window.location.reload();
                        } catch (err: any) {
                          alert('Failed to checkout room: ' + err.message);
                        }
                      }
                    }}
                    className="text-xs px-3 py-1.5 border border-red-500/20 text-red-500 hover:bg-red-500/10 rounded-md transition-colors"
                  >
                    Checkout Guest
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {roomTasks.map(task => (
                <TaskCard
                  key={task.id}
                  task={task}
                  onUpdateStatus={onUpdateStatus}
                  isNew={newTaskIds.has(task.id)}
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
