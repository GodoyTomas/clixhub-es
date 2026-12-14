import React from 'react';

export default function UnitDetailLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-6 w-56 rounded-lg bg-surface-900" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-4">
          <div className="aspect-[10/11] w-full rounded-2xl bg-surface-900 border border-surface-800" />
          <div className="h-56 rounded-2xl bg-surface-900 border border-surface-800" />
        </div>
        <div className="lg:col-span-8 space-y-5">
          <div className="h-72 rounded-2xl bg-surface-900 border border-surface-800" />
          <div className="h-44 rounded-2xl bg-surface-900 border border-surface-800" />
        </div>
      </div>
    </div>
  );
}
