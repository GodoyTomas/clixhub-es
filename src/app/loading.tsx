import React from 'react';

export default function Loading() {
  return (
    <div className="space-y-5 animate-pulse">
      <div className="h-36 rounded-2xl bg-surface-900 border border-surface-800" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            className="h-80 rounded-2xl bg-surface-900 border border-surface-800"
          />
        ))}
      </div>
    </div>
  );
}
