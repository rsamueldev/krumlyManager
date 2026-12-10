import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Producto } from '../../services/productosService';
import { useTasaCambio } from '../../context/TasaCambioContext';
import {
  clasificarGalleta,
  obtenerGalletasParaCombos,
  obtenerSlotsParaCombo,
  TipoGalleta,
} from '../../utils/comboUtils';
import {
  X,
  Sparkles,
  Package,
  CheckCircle2,
  Cookie,
  AlertCircle,
  Plus,
  Minus,
  Search,
  RotateCcw,
} from 'lucide-react';

export interface GalletaComboSeleccionada {
  producto: Producto;
  slotNombre: string;
}

interface ModalPersonalizarComboProps {
  combo: Producto;
  todosProductos: Producto[];
  onClose: () => void;
  onConfirmar: (combo: Producto, galletas: GalletaComboSeleccionada[], cantidad: number) => void;
}

export const ModalPersonalizarCombo: React.FC<ModalPersonalizarComboProps> = ({
  combo,
  todosProductos,
  onClose,
  onConfirmar,
}) => {
  const { tasaCambioBs } = useTasaCambio();

  const galletasDisponibles = useMemo(() => {
    return obtenerGalletasParaCombos(todosProductos);
  }, [todosProductos]);

  const capacidadCaja = useMemo(() => {
    const slots = obtenerSlotsParaCombo(combo);
    return Math.max(1, slots.length);
  }, [combo]);

  const [cantidades, setCantidades] = useState<Record<string, number | ''>>({});
  const [cantidadCajas, setCantidadCajas] = useState<number>(1);
  const [busqueda, setBusqueda] = useState<string>('');

  const totalSeleccionado = useMemo(() => {
    return Object.values(cantidades).reduce<number>((sum, val) => sum + (Number(val) || 0), 0);
  }, [cantidades]);

  const restante = Math.max(0, capacidadCaja - totalSeleccionado);

  const galletasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return galletasDisponibles;
    return galletasDisponibles.filter((g) => g.nombre.toLowerCase().includes(q));
  }, [galletasDisponibles, busqueda]);

  const setCantidadProducto = (prod: Producto, nuevoValor: number | '') => {
    if (nuevoValor === '') {
      setCantidades((prev) => ({ ...prev, [prod.id]: '' }));
      return;
    }
    const maxPorStock = Math.floor((prod.stockActual || 0) / cantidadCajas);
    const actual = Number(cantidades[prod.id]) || 0;
    const maxPorCapacidad = actual + restante;
    const clamped = Math.max(0, Math.min(nuevoValor, maxPorStock, maxPorCapacidad));
    setCantidades((prev) => ({ ...prev, [prod.id]: clamped }));
  };

  const stockValido = useMemo(() => {
    return Object.entries(cantidades).every(([prodId, qty]) => {
      const n = Number(qty) || 0;
      if (n <= 0) return true;
      const prod = galletasDisponibles.find((g) => g.id === prodId);
      return Boolean(prod && (prod.stockActual || 0) >= n * cantidadCajas);
    });
  }, [cantidades, galletasDisponibles, cantidadCajas]);

  const comboCompleto = totalSeleccionado === capacidadCaja && stockValido;

  const handleConfirmar = () => {
    if (!comboCompleto) return;

    const listaGalletas: GalletaComboSeleccionada[] = [];
    for (const prod of galletasDisponibles) {
      const qty = Number(cantidades[prod.id]) || 0;
      for (let i = 0; i < qty; i++) {
        listaGalletas.push({
          producto: prod,
          slotNombre: combo.nombre,
        });
      }
    }

    onConfirmar(combo, listaGalletas, cantidadCajas);
  };

  const badgeTipo = (tipo: TipoGalleta) => {
    switch (tipo) {
      case 'premium':
        return (
          <span className="px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
            ✨ Premium
          </span>
        );
      case 'especial':
        return (
          <span className="px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-purple-100 text-purple-800 border border-purple-300">
            🌟 Especial
          </span>
        );
      case 'clasica':
      default:
        return (
          <span className="px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
            🍪 Clásica
          </span>
        );
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-fade-in">
      <div className="bg-white rounded-2xl shadow-2xl border border-krumly-border w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden my-auto">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-krumly-border flex items-center justify-between bg-white shrink-0">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-purple-50 rounded-xl text-purple-700 border border-purple-200">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="font-heading text-base sm:text-lg font-bold text-krumly-chocolate">
                  Armar {combo.nombre}
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-extrabold">
                  {capacidadCaja} uds
                </span>
              </div>
              <p className="text-xs text-gray-500">
                Elige cualquier combinación de galletas hasta completar {capacidadCaja} unidades.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 p-1.5 rounded-xl hover:bg-gray-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Barra de Progreso y Buscador */}
        <div className="px-4 sm:px-5 py-3 bg-purple-50/60 border-b border-purple-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center space-x-3">
            <div className="flex items-center space-x-1.5">
              <Sparkles className="w-4 h-4 text-purple-600" />
              <span className="text-xs font-extrabold text-purple-950">
                Seleccionadas: {totalSeleccionado} / {capacidadCaja}
              </span>
            </div>
            {restante > 0 ? (
              <span className="text-[11px] font-semibold text-amber-700 bg-amber-100/80 px-2 py-0.5 rounded-md">
                Faltan {restante}
              </span>
            ) : (
              <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md inline-flex items-center space-x-1">
                <CheckCircle2 className="w-3 h-3" />
                <span>¡Caja completa!</span>
              </span>
            )}
            {totalSeleccionado > 0 && (
              <button
                type="button"
                onClick={() => setCantidades({})}
                className="text-[11px] font-bold text-gray-500 hover:text-red-600 inline-flex items-center space-x-1 cursor-pointer"
                title="Reiniciar selección"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Limpiar</span>
              </button>
            )}
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Buscar sabor..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 bg-white border border-purple-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-purple-400"
            />
          </div>
        </div>

        {/* Grilla única de galletas */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {galletasFiltradas.length === 0 ? (
            <div className="text-center py-10 text-xs text-gray-400">
              No se encontraron galletas con ese nombre.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {galletasFiltradas.map((g) => {
                const qty = Number(cantidades[g.id]) || 0;
                const sinStock = (g.stockActual || 0) < cantidadCajas;
                const tipo = clasificarGalleta(g);

                return (
                  <div
                    key={g.id}
                    className={`p-3.5 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                      qty > 0
                        ? 'bg-purple-50/50 border-purple-400 shadow-xs'
                        : sinStock
                        ? 'bg-gray-50 border-gray-200 opacity-55'
                        : 'bg-white border-gray-200 hover:border-purple-300'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        {badgeTipo(tipo)}
                        <span
                          className={`text-[10px] font-bold ${
                            sinStock ? 'text-red-500' : 'text-emerald-700'
                          }`}
                        >
                          {sinStock ? 'Agotado' : `Stock: ${g.stockActual} uds`}
                        </span>
                      </div>
                      <h4 className="font-bold text-xs text-krumly-chocolate truncate">{g.nombre}</h4>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        disabled={qty <= 0}
                        onClick={() => setCantidadProducto(g, Math.max(0, qty - 1))}
                        className="w-8 h-8 rounded-xl border border-gray-300 bg-white hover:bg-gray-100 disabled:opacity-40 flex items-center justify-center text-gray-700 cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>

                      <input
                        type="number"
                        min="0"
                        value={cantidades[g.id] ?? 0}
                        disabled={sinStock}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) =>
                          setCantidadProducto(
                            g,
                            e.target.value === '' ? '' : Math.max(0, Math.floor(Number(e.target.value))),
                          )
                        }
                        onBlur={() => {
                          if (cantidades[g.id] === '') {
                            setCantidadProducto(g, 0);
                          }
                        }}
                        className="w-14 py-1 text-center text-xs font-extrabold text-krumly-chocolate bg-white border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-purple-400"
                      />

                      <button
                        type="button"
                        disabled={sinStock || restante <= 0 || (g.stockActual || 0) < (qty + 1) * cantidadCajas}
                        onClick={() => setCantidadProducto(g, qty + 1)}
                        className="w-8 h-8 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-40 text-white flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-krumly-border bg-gray-50 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <div className="flex items-center space-x-3">
            <span className="text-xs font-bold text-gray-600">Cajas:</span>
            <div className="flex items-center space-x-1.5">
              <button
                type="button"
                onClick={() => setCantidadCajas((c) => Math.max(1, c - 1))}
                className="w-7 h-7 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 flex items-center justify-center cursor-pointer"
              >
                <Minus className="w-3 h-3" />
              </button>
              <span className="w-7 text-center text-xs font-extrabold text-krumly-chocolate">
                {cantidadCajas}
              </span>
              <button
                type="button"
                onClick={() => setCantidadCajas((c) => c + 1)}
                className="w-7 h-7 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 flex items-center justify-center cursor-pointer"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
            <div className="text-xs">
              <span className="font-extrabold text-krumly-chocolate">
                ${(Number(combo.precioVenta) * cantidadCajas).toFixed(2)}
              </span>
              <span className="text-[10px] text-gray-500 ml-1.5">
                (Bs. {(Number(combo.precioVenta) * cantidadCajas * tasaCambioBs).toFixed(2)})
              </span>
            </div>
          </div>

          <div className="flex items-center space-x-2 w-full sm:w-auto justify-end">
            {!comboCompleto && (
              <span className="text-[11px] text-amber-700 font-semibold inline-flex items-center space-x-1 mr-1">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>Completa {capacidadCaja} uds</span>
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-gray-300 bg-white hover:bg-gray-100 text-gray-700 rounded-xl text-xs font-bold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!comboCompleto}
              onClick={handleConfirmar}
              className="px-5 py-2 bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white rounded-xl text-xs font-extrabold flex items-center space-x-1.5 cursor-pointer"
            >
              <Cookie className="w-4 h-4" />
              <span>Agregar al Carrito</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};
