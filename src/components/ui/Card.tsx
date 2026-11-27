import React from 'react';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  /** Untuk tautan jangkar (mis. #tagihan). */
  id?: string;
  onClick?: () => void;
  /** Warna tepi kartu. "sukses" untuk kartu hasil simpan. */
  nada?: 'biasa' | 'sukses';
}

export function Card({ children, className = '', id, onClick, nada = 'biasa' }: CardProps) {
  // Warna tepi ditentukan di sini, bukan lewat className, karena dua kelas warna tepi saling bertabrakan
  // dan yang menang ditentukan urutan CSS, bukan urutan penulisan.
  const tepi = nada === 'sukses' ? 'border-emerald-200' : 'border-gray-100';
  return (
    <div
      id={id}
      onClick={onClick}
      className={`bg-white rounded-2xl border ${tepi} shadow-sm p-4 sm:p-5 ${
        onClick ? 'cursor-pointer hover:border-gray-200 hover:shadow-md transition-all' : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}
