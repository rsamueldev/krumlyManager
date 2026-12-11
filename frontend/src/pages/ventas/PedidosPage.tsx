import React, { useEffect, useMemo, useState } from 'react';
import { useData } from '../../context/DataContext';
import { useTasaCambio } from '../../context/TasaCambioContext';
import {
  cambiarEstadoPedidoApi,
  cobrarPedidoApi,
  createPedidoApi,
  entregarPedidoApi,
  EstadoPedido,
  fetchPedidosApi,
  Pedido,
  registrarAbonoPedidoApi,
  TipoEntrega,
  updatePedidoApi,
} from '../../services/pedidosService';
import { fetchClientesApi, Cliente } from '../../services/clientesService';
import { VentaPagoPayload } from '../../services/ventasService';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChefHat,
  Clock,
  ClipboardList,
  CreditCard,
  DollarSign,
  Edit3,
  MapPin,
  PackageCheck,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Trash2,
  TrendingUp,
  User,
  X,
  XCircle,
} from 'lucide-react';

type FiltroTab = 'activos' | 'pendiente' | 'en_preparacion' | 'listo' | 'historial';

const ESTADO_CONFIG: Record<
  EstadoPedido,
  { label: string; badgeClass: string; borderClass: string }
> = {
  pendiente: {
    label: 'Pendiente',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    borderClass: 'border-l-4 border-l-amber-400',
  },
  en_preparacion: {
    label: 'En Preparación',
    badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-200',
    borderClass: 'border-l-4 border-l-cyan-500',
  },
  listo: {
    label: 'Listo para Entregar',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    borderClass: 'border-l-4 border-l-emerald-500',
  },
  pagado: {
    label: 'Pagado',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    borderClass: 'border-l-4 border-l-indigo-500',
  },
  cancelado: {
    label: 'Cancelado',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    borderClass: 'border-l-4 border-l-red-400',
  },
};

function calcularTiempoRestante(fechaEntregaIso: string): { texto: string; urgente: boolean; vencido: boolean } {
  const ahora = Date.now();
  const entrega = new Date(fechaEntregaIso).getTime();
  const diffMs = entrega - ahora;

  if (isNaN(entrega)) return { texto: 'Fecha inválida', urgente: false, vencido: false };
  if (diffMs < 0) {
    const horasAtraso = Math.abs(Math.floor(diffMs / (1000 * 60 * 60)));
    if (horasAtraso < 1) return { texto: '¡Entrega atrasada!', urgente: true, vencido: true };
    if (horasAtraso < 24) return { texto: `Atrasado ${horasAtraso}h`, urgente: true, vencido: true };
    const diasAtraso = Math.floor(horasAtraso / 24);
    return { texto: `Atrasado ${diasAtraso}d`, urgente: true, vencido: true };
  }

  const mins = Math.floor(diffMs / (1000 * 60));
  if (mins < 60) return { texto: `En ${mins} min`, urgente: true, vencido: false };

  const horas = Math.floor(mins / 60);
  if (horas < 24) return { texto: `En ${horas}h`, urgente: horas <= 4, vencido: false };

  const dias = Math.floor(horas / 24);
  const horasRest = horas % 24;
  return {
    texto: horasRest > 0 ? `En ${dias}d ${horasRest}h` : `En ${dias} día${dias === 1 ? '' : 's'}`,
    urgente: false,
    vencido: false,
  };
}

export const PedidosPage: React.FC = () => {
  const { productos, obtenerProductos, refrescarProductos } = useData();
  const { tasaCambioBs, formatearUSD, convertirUSDToVES } = useTasaCambio();

  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [cargando, setCargando] = useState<boolean>(true);
  const [tab, setTab] = useState<FiltroTab>('activos');
  const [busqueda, setBusqueda] = useState<string>('');
  const [procesandoId, setProcesandoId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tipo: 'ok' | 'err'; texto: string } | null>(null);

  // Modal Detalle
  const [pedidoDetalle, setPedidoDetalle] = useState<Pedido | null>(null);

  // Modal Nuevo / Editar Pedido
  const [modalNuevoAbierto, setModalNuevoAbierto] = useState<boolean>(false);
  const [pedidoEditando, setPedidoEditando] = useState<Pedido | null>(null);
  const [clienteId, setClienteId] = useState<string>('');
  const [clienteNombre, setClienteNombre] = useState<string>('');
  const [clienteTelefono, setClienteTelefono] = useState<string>('');
  const [fechaEntrega, setFechaEntrega] = useState<string>('');
  const [tipoEntrega, setTipoEntrega] = useState<TipoEntrega>('retiro');
  const [direccionEntrega, setDireccionEntrega] = useState<string>('');
  const [abonoUsd, setAbonoUsd] = useState<number | ''>(0);
  const [notas, setNotas] = useState<string>('');
  const [itemsNuevo, setItemsNuevo] = useState<Array<{ productoId: string; cantidad: number | '' }>>([]);
  const [prodDraftId, setProdDraftId] = useState<string>('');
  const [cantDraft, setCantDraft] = useState<number | ''>(1);
  const [guardandoNuevo, setGuardandoNuevo] = useState<boolean>(false);
  const [errorNuevo, setErrorNuevo] = useState<string | null>(null);

  // Modal Cobrar / Abonar / Convertir en Venta
  const [pedidoCobrar, setPedidoCobrar] = useState<Pedido | null>(null);
  const [modoPago, setModoPago] = useState<'completo' | 'abono'>('completo');
  const [montoAbonoInput, setMontoAbonoInput] = useState<number | ''>(0);
  const [metodoPago, setMetodoPago] = useState<VentaPagoPayload['metodoPago']>('pago_movil');
  const [referenciaPago, setReferenciaPago] = useState<string>('');
  const [cobrando, setCobrando] = useState<boolean>(false);
  const [errorCobro, setErrorCobro] = useState<string | null>(null);

  const mostrarToast = (texto: string, tipo: 'ok' | 'err' = 'ok') => {
    setToast({ texto, tipo });
    setTimeout(() => setToast(null), 3500);
  };

  const cargarDatos = async () => {
    setCargando(true);
    try {
      const [peds, clis] = await Promise.all([fetchPedidosApi(), fetchClientesApi({ activo: true })]);
      setPedidos(peds);
      setClientes(clis);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    obtenerProductos();
    cargarDatos();
  }, [obtenerProductos]);

  // KPIs sobre pedidos activos (pendiente, en_preparacion, listo)
  const kpis = useMemo(() => {
    const activos = pedidos.filter(
      (p) => p.estado === 'pendiente' || p.estado === 'en_preparacion' || p.estado === 'listo',
    );
    const ingresoAprox = activos.reduce((sum, p) => sum + (p.totalPedido || 0), 0);
    const gananciaAprox = activos.reduce((sum, p) => sum + (p.gananciaEstimadaUsd || 0), 0);
    return {
      cantidadActivos: activos.length,
      pendientes: activos.filter((p) => p.estado === 'pendiente').length,
      enPreparacion: activos.filter((p) => p.estado === 'en_preparacion').length,
      listos: activos.filter((p) => p.estado === 'listo').length,
      ingresoAprox,
      gananciaAprox,
    };
  }, [pedidos]);

  // Resumen de unidades pedidas (pendiente + en_preparacion) para facilitar producción
  const resumenProduccion = useMemo(() => {
    const porProducir = pedidos.filter(
      (p) => p.estado === 'pendiente' || p.estado === 'en_preparacion',
    );
    const mapa = new Map<string, { productoId: string; nombre: string; cantidad: number }>();
    for (const ped of porProducir) {
      for (const det of ped.detalles) {
        const nombre = det.producto?.nombre || 'Producto';
        const prev = mapa.get(det.productoId);
        if (prev) {
          prev.cantidad += det.cantidad;
        } else {
          mapa.set(det.productoId, { productoId: det.productoId, nombre, cantidad: det.cantidad });
        }
      }
    }
    const items = Array.from(mapa.values()).sort((a, b) => b.cantidad - a.cantidad);
    const totalUnidades = items.reduce((s, i) => s + i.cantidad, 0);
    return { items, totalUnidades, totalPedidos: porProducir.length };
  }, [pedidos]);

  const pedidosFiltrados = useMemo(() => {
    return pedidos.filter((p) => {
      if (tab === 'activos') {
        if (p.estado === 'pagado' || p.estado === 'cancelado') return false;
      } else if (tab === 'historial') {
        if (p.estado !== 'pagado' && p.estado !== 'cancelado') return false;
      } else if (p.estado !== tab) {
        return false;
      }

      if (!busqueda.trim()) return true;
      const q = busqueda.toLowerCase();
      return (
        p.clienteNombre.toLowerCase().includes(q) ||
        p.codigoPedido.toLowerCase().includes(q) ||
        (p.clienteTelefono && p.clienteTelefono.toLowerCase().includes(q)) ||
        (p.notas && p.notas.toLowerCase().includes(q))
      );
    });
  }, [pedidos, tab, busqueda]);

  const handleCambiarEstado = async (pedido: Pedido, nuevoEstado: EstadoPedido) => {
    setProcesandoId(pedido.id);
    try {
      const actualizado = await cambiarEstadoPedidoApi(pedido.id, nuevoEstado);
      setPedidos((prev) => prev.map((p) => (p.id === actualizado.id ? actualizado : p)));
      if (pedidoDetalle?.id === actualizado.id) {
        setPedidoDetalle(actualizado);
      }
      mostrarToast(`Pedido ${actualizado.codigoPedido} actualizado a "${ESTADO_CONFIG[nuevoEstado].label}".`);
    } catch (err: any) {
      mostrarToast(err.message || 'No se pudo cambiar el estado.', 'err');
    } finally {
      setProcesandoId(null);
    }
  };

  const abrirModalNuevo = () => {
    setPedidoEditando(null);
    setErrorNuevo(null);
    setClienteId('');
    setClienteNombre('');
    setClienteTelefono('');
    // Default: mañana a las 3:00 PM en formato datetime-local
    const manana = new Date(Date.now() + 24 * 60 * 60 * 1000);
    manana.setHours(15, 0, 0, 0);
    const localIso = new Date(manana.getTime() - manana.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
    setFechaEntrega(localIso);
    setTipoEntrega('retiro');
    setDireccionEntrega('');
    setAbonoUsd(0);
    setNotas('');
    const activos = productos.filter((p) => p.activo);
    setProdDraftId(activos[0]?.id || '');
    setCantDraft(1);
    setItemsNuevo([]);
    setModalNuevoAbierto(true);
  };

  const abrirModalEditar = (pedido: Pedido) => {
    setPedidoEditando(pedido);
    setErrorNuevo(null);
    setClienteId(pedido.clienteId || '');
    setClienteNombre(pedido.clienteNombre);
    setClienteTelefono(pedido.clienteTelefono || '');
    const d = new Date(pedido.fechaEntrega);
    const localIso = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    setFechaEntrega(localIso);
    setTipoEntrega(pedido.tipoEntrega);
    setDireccionEntrega(pedido.direccionEntrega || '');
    setAbonoUsd(pedido.abonoUsd || 0);
    setNotas(pedido.notas || '');
    const activos = productos.filter((p) => p.activo);
    setProdDraftId(activos[0]?.id || '');
    setCantDraft(1);
    setItemsNuevo(pedido.detalles.map((det) => ({ productoId: det.productoId, cantidad: det.cantidad })));
    setPedidoDetalle(null);
    setModalNuevoAbierto(true);
  };

  const agregarProductoAPedido = () => {
    const qty = Math.floor(Number(cantDraft) || 0);
    if (!prodDraftId || qty <= 0) return;
    setItemsNuevo((prev) => {
      const idx = prev.findIndex((i) => i.productoId === prodDraftId);
      if (idx >= 0) {
        return prev.map((row, i) =>
          i === idx ? { ...row, cantidad: (Number(row.cantidad) || 0) + qty } : row,
        );
      }
      return [...prev, { productoId: prodDraftId, cantidad: qty }];
    });
  };

  const totalNuevoEstimado = useMemo(() => {
    return itemsNuevo.reduce((sum, item) => {
      const prod = productos.find((p) => p.id === item.productoId);
      return sum + (Number(prod?.precioVenta) || 0) * (Number(item.cantidad) || 0);
    }, 0);
  }, [itemsNuevo, productos]);

  const handleCrearPedido = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clienteNombre.trim()) {
      setErrorNuevo('El nombre del cliente es obligatorio.');
      return;
    }
    if (!fechaEntrega) {
      setErrorNuevo('La fecha de entrega es obligatoria.');
      return;
    }
    const validDetalles = itemsNuevo
      .filter((i) => i.productoId && Number(i.cantidad) > 0)
      .map((i) => ({ productoId: i.productoId, cantidad: Math.floor(Number(i.cantidad)) }));

    if (validDetalles.length === 0) {
      setErrorNuevo('Agrega al menos un producto al pedido.');
      return;
    }

    setGuardandoNuevo(true);
    setErrorNuevo(null);
    try {
      const payload = {
        clienteId: clienteId || undefined,
        clienteNombre: clienteNombre.trim(),
        clienteTelefono: clienteTelefono.trim() || undefined,
        fechaEntrega: new Date(fechaEntrega).toISOString(),
        tipoEntrega,
        direccionEntrega: tipoEntrega === 'delivery' ? direccionEntrega.trim() || undefined : undefined,
        abonoUsd: Number(abonoUsd) || 0,
        notas: notas.trim() || undefined,
        detalles: validDetalles,
      };

      if (pedidoEditando) {
        const actualizado = await updatePedidoApi(pedidoEditando.id, payload);
        setPedidos((prev) =>
          prev
            .map((p) => (p.id === actualizado.id ? actualizado : p))
            .sort((a, b) => new Date(a.fechaEntrega).getTime() - new Date(b.fechaEntrega).getTime()),
        );
        setModalNuevoAbierto(false);
        setPedidoEditando(null);
        mostrarToast(`Pedido ${actualizado.codigoPedido} actualizado correctamente.`);
      } else {
        const creado = await createPedidoApi(payload);
        setPedidos((prev) =>
          [creado, ...prev].sort(
            (a, b) => new Date(a.fechaEntrega).getTime() - new Date(b.fechaEntrega).getTime(),
          ),
        );
        setModalNuevoAbierto(false);
        mostrarToast(`Pedido ${creado.codigoPedido} agendado correctamente.`);
      }
    } catch (err: any) {
      setErrorNuevo(err.message || 'Error al guardar el pedido.');
    } finally {
      setGuardandoNuevo(false);
    }
  };

  const abrirModalCobro = (pedido: Pedido) => {
    setErrorCobro(null);
    setModoPago('completo');
    setMontoAbonoInput(pedido.saldoPendienteUsd || pedido.totalPedido);
    setMetodoPago('pago_movil');
    setReferenciaPago('');
    setPedidoCobrar(pedido);
  };

  const handleMarcarEntregado = async (pedido: Pedido) => {
    setProcesandoId(pedido.id);
    try {
      const actualizado = await entregarPedidoApi(pedido.id);
      setPedidos((prev) => prev.map((p) => (p.id === actualizado.id ? actualizado : p)));
      if (pedidoDetalle?.id === actualizado.id) {
        setPedidoDetalle(actualizado);
      }
      await refrescarProductos();
      mostrarToast(`¡Pedido ${actualizado.codigoPedido} entregado!`);
    } catch (err: any) {
      mostrarToast(err.message || 'Error al marcar como entregado.', 'err');
    } finally {
      setProcesandoId(null);
    }
  };

  const handleConfirmarCobro = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pedidoCobrar) return;
    setCobrando(true);
    setErrorCobro(null);

    try {
      if (modoPago === 'abono') {
        const monto = Number(montoAbonoInput) || 0;
        if (monto <= 0) {
          setErrorCobro('Ingresa un monto de abono válido.');
          setCobrando(false);
          return;
        }
        const actualizado = await registrarAbonoPedidoApi(pedidoCobrar.id, monto);
        setPedidos((prev) => prev.map((p) => (p.id === actualizado.id ? actualizado : p)));
        if (pedidoDetalle?.id === actualizado.id) {
          setPedidoDetalle(actualizado);
        }
        setPedidoCobrar(null);
        mostrarToast(`Abono registrado en ${actualizado.codigoPedido}.`);
        return;
      }

      const montoUsd = Number(pedidoCobrar.totalPedido);
      const esVes = metodoPago !== 'efectivo_usd';
      const pago: VentaPagoPayload = {
        metodoPago,
        montoUsd,
        ...(esVes
          ? {
              montoVes: Number(convertirUSDToVES(montoUsd).toFixed(2)),
              tasaCambio: tasaCambioBs,
            }
          : {}),
        ...(referenciaPago.trim() ? { referenciaPago: referenciaPago.trim() } : {}),
      };

      const actualizado = await cobrarPedidoApi(pedidoCobrar.id, [pago]);
      setPedidos((prev) => prev.map((p) => (p.id === actualizado.id ? actualizado : p)));
      if (pedidoDetalle?.id === actualizado.id) {
        setPedidoDetalle(actualizado);
      }
      setPedidoCobrar(null);
      await refrescarProductos();
      mostrarToast(`¡Pago registrado en Ventas para ${actualizado.codigoPedido}!`);
    } catch (err: any) {
      setErrorCobro(err.message || 'Error al procesar el cobro del pedido.');
    } finally {
      setCobrando(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-lg border text-xs font-bold flex items-center space-x-2 ${
            toast.tipo === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {toast.tipo === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          <span>{toast.texto}</span>
        </div>
      )}

      {/* Header */}
      <div className="bg-white rounded-2xl p-6 border border-krumly-border shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-krumly-red mb-1">
            <ClipboardList className="w-5 h-5" />
            <span className="text-xs font-bold tracking-wider uppercase">Agenda & Encargos</span>
          </div>
          <h1 className="font-heading text-2xl font-bold text-krumly-chocolate tracking-tight">
            Gestión de Pedidos
          </h1>
          <p className="text-xs text-gray-500 mt-1 max-w-2xl">
            Organiza tus encargos por fecha de entrega, pásalos a preparación y conviértelos en venta real al cobrarlos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            onClick={cargarDatos}
            disabled={cargando}
            className="px-3.5 py-2.5 bg-gray-50 hover:bg-gray-100 border border-gray-300 text-gray-700 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${cargando ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>

          <button
            onClick={abrirModalNuevo}
            className="px-4 py-2.5 bg-krumly-red hover:bg-krumly-red-dark text-white rounded-xl text-xs font-extrabold shadow-sm flex items-center space-x-1.5 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Nuevo Pedido</span>
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-krumly-border shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Pedidos Activos</p>
            <p className="text-2xl font-extrabold text-krumly-chocolate mt-1">{kpis.cantidadActivos}</p>
            <p className="text-[11px] text-gray-500 mt-0.5">
              {kpis.pendientes} pendientes • {kpis.enPreparacion} en prep. • {kpis.listos} listos
            </p>
          </div>
          <div className="p-3 bg-amber-50 text-amber-700 rounded-xl border border-amber-200">
            <ClipboardList className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-krumly-border shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Ingreso Aproximado</p>
            <p className="text-2xl font-extrabold text-krumly-chocolate mt-1">
              {formatearUSD(kpis.ingresoAprox)}
            </p>
            <p className="text-[11px] text-gray-500 mt-0.5">Proyección de pedidos activos</p>
          </div>
          <div className="p-3 bg-cyan-50 text-cyan-700 rounded-xl border border-cyan-200">
            <DollarSign className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-krumly-border shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Ganancia Aproximada</p>
            <p className="text-2xl font-extrabold text-emerald-700 mt-1">
              {formatearUSD(kpis.gananciaAprox)}
            </p>
            <p className="text-[11px] text-gray-500 mt-0.5">Ingreso menos costo directo</p>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-700 rounded-xl border border-emerald-200">
            <TrendingUp className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Resumen de Unidades Pedidas para Producción */}
      {resumenProduccion.items.length > 0 && (
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-krumly-border shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center space-x-2">
              <ChefHat className="w-4 h-4 text-cyan-700" />
              <h2 className="text-xs font-bold text-krumly-chocolate uppercase tracking-wider">
                Unidades Pedidas (Pendientes + En Preparación)
              </h2>
            </div>
            <span className="text-xs font-extrabold text-cyan-800 bg-cyan-50 border border-cyan-200 px-2.5 py-1 rounded-full">
              Total: {resumenProduccion.totalUnidades} uds en {resumenProduccion.totalPedidos} pedido(s)
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {resumenProduccion.items.map((item) => (
              <div
                key={item.productoId}
                className="px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-xl text-xs flex items-center space-x-2"
              >
                <span className="font-semibold text-krumly-chocolate">{item.nombre}</span>
                <span className="px-2 py-0.5 bg-krumly-chocolate text-white rounded-md font-extrabold text-[11px]">
                  {item.cantidad}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filtros y Buscador */}
      <div className="bg-white rounded-2xl p-4 border border-krumly-border shadow-xs flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'activos', label: 'Activos' },
              { id: 'pendiente', label: 'Pendientes' },
              { id: 'en_preparacion', label: 'En Preparación' },
              { id: 'listo', label: 'Listos' },
              { id: 'historial', label: 'Pagados / Cancelados' },
            ] as Array<{ id: FiltroTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                tab === t.id
                  ? 'bg-krumly-chocolate text-white shadow-xs'
                  : 'bg-gray-50 text-gray-600 hover:bg-gray-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Buscar cliente, código, notas..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-krumly-red/20 focus:border-krumly-red"
          />
        </div>
      </div>

      {/* Grid de Tarjetas de Pedidos */}
      {cargando ? (
        <div className="bg-white rounded-2xl p-12 border border-krumly-border text-center text-xs text-gray-500">
          Cargando pedidos...
        </div>
      ) : pedidosFiltrados.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 border border-krumly-border text-center space-y-2">
          <ClipboardList className="w-10 h-10 text-gray-300 mx-auto" />
          <p className="text-sm font-bold text-gray-600">No hay pedidos en esta vista</p>
          <p className="text-xs text-gray-400">Crea un nuevo pedido para comenzar a agendar entregas.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {pedidosFiltrados.map((pedido) => {
            const cfg = ESTADO_CONFIG[pedido.estado];
            const tiempo = calcularTiempoRestante(pedido.fechaEntrega);
            const esActivo = pedido.estado !== 'pagado' && pedido.estado !== 'cancelado';

            return (
              <div
                key={pedido.id}
                onClick={() => setPedidoDetalle(pedido)}
                className={`bg-white rounded-2xl p-5 border border-krumly-border shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between gap-4 ${cfg.borderClass}`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                        {pedido.codigoPedido}
                      </span>
                      <h3 className="font-heading text-base font-bold text-krumly-chocolate truncate">
                        {pedido.clienteNombre}
                      </h3>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span
                        className={`px-2.5 py-1 rounded-full border text-[10px] font-bold ${cfg.badgeClass}`}
                      >
                        {cfg.label}
                      </span>
                      {pedido.ventaId && pedido.estado !== 'pagado' && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[9.5px] font-extrabold">
                          Pagado • Por entregar
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-gray-600">
                    <span className="inline-flex items-center space-x-1">
                      <Calendar className="w-3.5 h-3.5 text-gray-400" />
                      <span>
                        {new Date(pedido.fechaEntrega).toLocaleString('es-VE', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </span>
                    </span>

                    {esActivo && (
                      <span
                        className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          tiempo.vencido
                            ? 'bg-red-100 text-red-700'
                            : tiempo.urgente
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        <span>{tiempo.texto}</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-xs">
                    <span className="text-gray-500">
                      {pedido.detalles.reduce((s, d) => s + d.cantidad, 0)} uds •{' '}
                      {pedido.tipoEntrega === 'delivery' ? 'Delivery' : 'Retiro'}
                    </span>
                    <div className="text-right">
                      <span className="font-extrabold text-krumly-chocolate text-sm">
                        {formatearUSD(pedido.totalPedido)}
                      </span>
                      {pedido.abonoUsd > 0 && pedido.estado !== 'pagado' && (
                        <span className="block text-[10px] text-amber-700 font-semibold">
                          Resta: {formatearUSD(pedido.saldoPendienteUsd)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Botón de acción rápida en la tarjeta */}
                {pedido.estado === 'pendiente' && (
                  <button
                    type="button"
                    disabled={procesandoId === pedido.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCambiarEstado(pedido, 'en_preparacion');
                    }}
                    className="w-full py-2.5 px-3 bg-cyan-700 hover:bg-cyan-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 transition-colors cursor-pointer"
                  >
                    <ChefHat className="w-4 h-4" />
                    <span>Mandar a preparación</span>
                  </button>
                )}

                {pedido.estado === 'en_preparacion' && (
                  <button
                    type="button"
                    disabled={procesandoId === pedido.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCambiarEstado(pedido, 'listo');
                    }}
                    className="w-full py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 transition-colors cursor-pointer"
                  >
                    <PackageCheck className="w-4 h-4" />
                    <span>Marcar Pedido Listo</span>
                  </button>
                )}

                {pedido.estado === 'listo' && (
                  <button
                    type="button"
                    disabled={procesandoId === pedido.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (pedido.ventaId) {
                        handleMarcarEntregado(pedido);
                      } else {
                        abrirModalCobro(pedido);
                      }
                    }}
                    className="w-full py-2.5 px-3 bg-krumly-red hover:bg-krumly-red-dark disabled:opacity-50 text-white rounded-xl text-xs font-extrabold flex items-center justify-center space-x-1.5 transition-colors cursor-pointer"
                  >
                    {pedido.ventaId ? (
                      <>
                        <PackageCheck className="w-4 h-4" />
                        <span>Marcar Entregado</span>
                      </>
                    ) : (
                      <>
                        <CreditCard className="w-4 h-4" />
                        <span>Cobrar y Entregar</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ──────────────── MODAL DETALLE DEL PEDIDO ──────────────── */}
      {pedidoDetalle && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-krumly-border w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden my-auto">
            <div className="p-5 border-b border-krumly-border flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">
                  {pedidoDetalle.codigoPedido}
                </span>
                <h3 className="font-heading text-lg font-bold text-krumly-chocolate">
                  {pedidoDetalle.clienteNombre}
                </h3>
              </div>
              <button
                onClick={() => setPedidoDetalle(null)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-xl hover:bg-gray-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 bg-gray-50 p-3.5 rounded-xl border border-gray-200">
                <div>
                  <span className="text-gray-400 block text-[10px] font-bold uppercase">Creado</span>
                  <span className="font-semibold text-krumly-chocolate">
                    {new Date(pedidoDetalle.createdAt).toLocaleString('es-VE', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                  </span>
                </div>
                <div>
                  <span className="text-gray-400 block text-[10px] font-bold uppercase">Entrega</span>
                  <span className="font-semibold text-krumly-chocolate">
                    {new Date(pedidoDetalle.fechaEntrega).toLocaleString('es-VE', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                  </span>
                </div>
                <div>
                  <span className="text-gray-400 block text-[10px] font-bold uppercase">Estado</span>
                  <span className="font-bold text-krumly-chocolate">
                    {ESTADO_CONFIG[pedidoDetalle.estado].label}
                  </span>
                </div>
                <div>
                  <span className="text-gray-400 block text-[10px] font-bold uppercase">Tiempo Restante</span>
                  <span className="font-bold text-krumly-chocolate">
                    {pedidoDetalle.estado === 'pagado' || pedidoDetalle.estado === 'cancelado'
                      ? 'Cerrado'
                      : calcularTiempoRestante(pedidoDetalle.fechaEntrega).texto}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 text-gray-600">
                {pedidoDetalle.clienteTelefono && (
                  <span className="inline-flex items-center space-x-1.5">
                    <Phone className="w-3.5 h-3.5 text-gray-400" />
                    <span>{pedidoDetalle.clienteTelefono}</span>
                  </span>
                )}
                <span className="inline-flex items-center space-x-1.5">
                  <MapPin className="w-3.5 h-3.5 text-gray-400" />
                  <span>
                    {pedidoDetalle.tipoEntrega === 'delivery'
                      ? `Delivery: ${pedidoDetalle.direccionEntrega || 'Sin dirección'}`
                      : 'Retiro en tienda'}
                  </span>
                </span>
              </div>

              {pedidoDetalle.notas && (
                <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl text-amber-900">
                  <strong>Notas:</strong> {pedidoDetalle.notas}
                </div>
              )}

              <div className="space-y-2">
                <h4 className="font-bold text-gray-700 uppercase text-[11px]">Detalle del Pedido</h4>
                <div className="border border-gray-200 rounded-xl divide-y divide-gray-100">
                  {pedidoDetalle.detalles.map((d) => (
                    <div key={d.id} className="p-3 flex items-center justify-between">
                      <div>
                        <p className="font-bold text-krumly-chocolate">{d.producto?.nombre || 'Producto'}</p>
                        <p className="text-[11px] text-gray-500">
                          {d.cantidad} x {formatearUSD(d.precioUnitario)}
                        </p>
                      </div>
                      <span className="font-extrabold text-krumly-chocolate">
                        {formatearUSD(d.subtotal)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-krumly-cream/30 border border-krumly-border rounded-xl p-3.5 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-gray-600">Monto Total:</span>
                  <span className="font-extrabold text-krumly-chocolate text-sm">
                    {formatearUSD(pedidoDetalle.totalPedido)}
                  </span>
                </div>
                {pedidoDetalle.abonoUsd > 0 && (
                  <div className="flex justify-between text-amber-800">
                    <span>Abono recibido:</span>
                    <span className="font-bold">- {formatearUSD(pedidoDetalle.abonoUsd)}</span>
                  </div>
                )}
                <div className="flex justify-between text-emerald-700 pt-1 border-t border-krumly-border/60">
                  <span>Ganancia aprox.:</span>
                  <span className="font-bold">{formatearUSD(pedidoDetalle.gananciaEstimadaUsd)}</span>
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-krumly-border bg-gray-50 flex flex-wrap items-center justify-between gap-2">
              {pedidoDetalle.estado !== 'pagado' && pedidoDetalle.estado !== 'cancelado' ? (
                <button
                  type="button"
                  disabled={procesandoId === pedidoDetalle.id}
                  onClick={() => handleCambiarEstado(pedidoDetalle, 'cancelado')}
                  className="px-3.5 py-2 border border-red-200 text-red-700 hover:bg-red-50 rounded-xl text-xs font-bold flex items-center space-x-1 cursor-pointer"
                >
                  <XCircle className="w-4 h-4" />
                  <span>Cancelar Pedido</span>
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center space-x-2">
                {pedidoDetalle.estado !== 'pagado' && pedidoDetalle.estado !== 'cancelado' && (
                  <button
                    type="button"
                    onClick={() => abrirModalEditar(pedidoDetalle)}
                    className="px-3.5 py-2 border border-gray-300 bg-white hover:bg-gray-100 text-krumly-chocolate rounded-xl text-xs font-bold flex items-center space-x-1 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Editar</span>
                  </button>
                )}
                {!pedidoDetalle.ventaId &&
                  pedidoDetalle.estado !== 'pagado' &&
                  pedidoDetalle.estado !== 'cancelado' && (
                    <button
                      type="button"
                      onClick={() => abrirModalCobro(pedidoDetalle)}
                      className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center space-x-1 cursor-pointer"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>Registrar Pago / Abono</span>
                    </button>
                  )}
                {pedidoDetalle.estado === 'pendiente' && (
                  <button
                    type="button"
                    onClick={() => handleCambiarEstado(pedidoDetalle, 'en_preparacion')}
                    className="px-4 py-2 bg-cyan-700 hover:bg-cyan-800 text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Mandar a preparación
                  </button>
                )}
                {pedidoDetalle.estado === 'en_preparacion' && (
                  <button
                    type="button"
                    onClick={() => handleCambiarEstado(pedidoDetalle, 'listo')}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Marcar Listo
                  </button>
                )}
                {pedidoDetalle.estado === 'listo' && (
                  <button
                    type="button"
                    onClick={() => abrirModalCobro(pedidoDetalle)}
                    className="px-4 py-2 bg-krumly-red hover:bg-krumly-red-dark text-white rounded-xl text-xs font-extrabold cursor-pointer"
                  >
                    Cobrar y Entregar
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPedidoDetalle(null)}
                  className="px-4 py-2 border border-gray-300 bg-white hover:bg-gray-100 text-gray-700 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ──────────────── MODAL NUEVO PEDIDO ──────────────── */}
      {modalNuevoAbierto && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-krumly-border w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden my-auto">
            <div className="p-5 border-b border-krumly-border flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 bg-krumly-red/10 text-krumly-red rounded-xl">
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <h3 className="font-heading text-lg font-bold text-krumly-chocolate">
                  {pedidoEditando ? `Editar Pedido ${pedidoEditando.codigoPedido}` : 'Nuevo Pedido'}
                </h3>
              </div>
              <button
                onClick={() => setModalNuevoAbierto(false)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-xl hover:bg-gray-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCrearPedido} className="flex flex-col flex-1 overflow-hidden min-h-0">
              <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
                {errorNuevo && (
                  <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl font-semibold">
                    {errorNuevo}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-gray-700 mb-1">
                      Cliente Registrado (opcional)
                    </label>
                    <select
                      value={clienteId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setClienteId(id);
                        const c = clientes.find((cl) => cl.id === id);
                        if (c) {
                          setClienteNombre(c.nombre);
                          setClienteTelefono(c.telefono || '');
                        }
                      }}
                      className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-krumly-red/20"
                    >
                      <option value="">-- Cliente nuevo / manual --</option>
                      {clientes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nombre} {c.telefono ? `(${c.telefono})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">
                      Nombre del Cliente <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={clienteNombre}
                        onChange={(e) => setClienteNombre(e.target.value)}
                        placeholder="Ej. María Pérez"
                        className="w-full pl-9 pr-3 py-2.5 bg-gray-50 border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-krumly-red/20"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Teléfono</label>
                    <input
                      type="text"
                      value={clienteTelefono}
                      onChange={(e) => setClienteTelefono(e.target.value)}
                      placeholder="Ej. 0414-1234567"
                      className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-krumly-red/20"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">
                      Fecha y Hora de Entrega <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="datetime-local"
                      value={fechaEntrega}
                      onChange={(e) => setFechaEntrega(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-krumly-red/20"
                      required
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Modalidad de Entrega</label>
                    <select
                      value={tipoEntrega}
                      onChange={(e) => setTipoEntrega(e.target.value as TipoEntrega)}
                      className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-krumly-red/20"
                    >
                      <option value="retiro">Retiro en tienda</option>
                      <option value="delivery">Delivery</option>
                    </select>
                  </div>

                  {tipoEntrega === 'delivery' && (
                    <div className="sm:col-span-2">
                      <label className="block font-bold text-gray-700 mb-1">Dirección de Delivery</label>
                      <input
                        type="text"
                        value={direccionEntrega}
                        onChange={(e) => setDireccionEntrega(e.target.value)}
                        placeholder="Zona, calle o punto de referencia"
                        className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-300 rounded-xl outline-none focus:ring-2 focus:ring-krumly-red/20"
                      />
                    </div>
                  )}
                </div>

                {/* Agregar Productos */}
                <div className="bg-gray-50 border border-gray-200 rounded-xl p-3.5 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                    <div className="sm:col-span-6">
                      <label className="block font-bold text-gray-700 mb-1">Producto / Combo</label>
                      <select
                        value={prodDraftId}
                        onChange={(e) => setProdDraftId(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-gray-300 rounded-xl font-semibold"
                      >
                        <option value="">-- Seleccionar --</option>
                        {productos
                          .filter((p) => p.activo)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.nombre} ({formatearUSD(p.precioVenta)})
                            </option>
                          ))}
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block font-bold text-gray-700 mb-1">Cantidad</label>
                      <input
                        type="number"
                        min="1"
                        value={cantDraft}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) =>
                          setCantDraft(e.target.value === '' ? '' : Math.max(0, Number(e.target.value)))
                        }
                        onBlur={() => {
                          if (cantDraft === '' || Number(cantDraft) < 1) setCantDraft(1);
                        }}
                        className="w-full px-3 py-2 bg-white border border-gray-300 rounded-xl font-bold"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <button
                        type="button"
                        onClick={agregarProductoAPedido}
                        className="w-full px-3 py-2 bg-krumly-chocolate hover:bg-black text-white rounded-xl font-bold flex items-center justify-center space-x-1 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Agregar</span>
                      </button>
                    </div>
                  </div>

                  {itemsNuevo.length > 0 && (
                    <div className="space-y-1.5">
                      {itemsNuevo.map((item, idx) => {
                        const prod = productos.find((p) => p.id === item.productoId);
                        return (
                          <div
                            key={item.productoId}
                            className="bg-white border border-gray-200 rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                          >
                            <span className="font-bold text-krumly-chocolate truncate flex-1">
                              {prod?.nombre} ({formatearUSD(prod?.precioVenta || 0)})
                            </span>
                            <input
                              type="number"
                              min="1"
                              value={item.cantidad}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => {
                                const val = e.target.value === '' ? '' : Math.max(0, Number(e.target.value));
                                setItemsNuevo((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, cantidad: val } : r)),
                                );
                              }}
                              onBlur={() => {
                                if (item.cantidad === '' || Number(item.cantidad) < 1) {
                                  setItemsNuevo((prev) =>
                                    prev.map((r, i) => (i === idx ? { ...r, cantidad: 1 } : r)),
                                  );
                                }
                              }}
                              className="w-16 px-2 py-1 border border-gray-300 rounded-lg text-center font-bold"
                            />
                            <button
                              type="button"
                              onClick={() => setItemsNuevo((prev) => prev.filter((_, i) => i !== idx))}
                              className="p-1 text-gray-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        );
                      })}
                      <div className="text-right font-extrabold text-krumly-chocolate pt-1">
                        Total Estimado: {formatearUSD(totalNuevoEstimado)}
                      </div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Abono / Anticipo ($ USD)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={abonoUsd}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) =>
                        setAbonoUsd(e.target.value === '' ? '' : Math.max(0, Number(e.target.value)))
                      }
                      onBlur={() => {
                        if (abonoUsd === '') setAbonoUsd(0);
                      }}
                      className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-300 rounded-xl font-bold outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Notas / Detalles</label>
                    <input
                      type="text"
                      value={notas}
                      onChange={(e) => setNotas(e.target.value)}
                      placeholder="Ej. Sin nueces, dedicatoria..."
                      className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-300 rounded-xl outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="p-4 border-t border-krumly-border bg-gray-50 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setModalNuevoAbierto(false)}
                  className="px-4 py-2 border border-gray-300 bg-white rounded-xl text-xs font-bold text-gray-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoNuevo || itemsNuevo.length === 0}
                  className="px-5 py-2 bg-krumly-red hover:bg-krumly-red-dark disabled:opacity-50 text-white rounded-xl text-xs font-extrabold cursor-pointer"
                >
                  {guardandoNuevo
                    ? 'Guardando...'
                    : pedidoEditando
                    ? 'Guardar Cambios'
                    : 'Agendar Pedido'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ──────────────── MODAL COBRAR Y CONVERTIR EN VENTA ──────────────── */}
      {pedidoCobrar && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-krumly-border w-full max-w-md overflow-hidden">
            <div className="p-5 border-b border-krumly-border flex items-center justify-between">
              <h3 className="font-heading text-base font-bold text-krumly-chocolate">
                Cobrar Pedido {pedidoCobrar.codigoPedido}
              </h3>
              <button
                onClick={() => setPedidoCobrar(null)}
                className="p-1 text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmarCobro} className="p-5 space-y-4 text-xs">
              {errorCobro && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl font-semibold">
                  {errorCobro}
                </div>
              )}

              <div className="bg-krumly-cream/40 border border-krumly-border rounded-xl p-3.5 space-y-1">
                <div className="flex justify-between">
                  <span className="text-gray-600">Cliente:</span>
                  <span className="font-bold text-krumly-chocolate">{pedidoCobrar.clienteNombre}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Total Venta:</span>
                  <span className="font-extrabold text-krumly-chocolate text-sm">
                    {formatearUSD(pedidoCobrar.totalPedido)}
                  </span>
                </div>
                <div className="flex justify-between text-gray-500">
                  <span>Equivalente Bs:</span>
                  <span className="font-semibold">
                    Bs. {convertirUSDToVES(pedidoCobrar.totalPedido).toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setModoPago('completo')}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                    modoPago === 'completo'
                      ? 'bg-krumly-chocolate text-white border-krumly-chocolate'
                      : 'bg-gray-50 text-gray-600 border-gray-200'
                  }`}
                >
                  Pago Completo (Venta Hoy)
                </button>
                <button
                  type="button"
                  onClick={() => setModoPago('abono')}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                    modoPago === 'abono'
                      ? 'bg-krumly-chocolate text-white border-krumly-chocolate'
                      : 'bg-gray-50 text-gray-600 border-gray-200'
                  }`}
                >
                  Abono Parcial
                </button>
              </div>

              {modoPago === 'abono' ? (
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Monto del Abono ($ USD)</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={montoAbonoInput}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) =>
                      setMontoAbonoInput(e.target.value === '' ? '' : Math.max(0, Number(e.target.value)))
                    }
                    className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-300 rounded-xl font-bold outline-none"
                    required
                  />
                </div>
              ) : (
                <>
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Método de Pago</label>
                    <select
                      value={metodoPago}
                      onChange={(e) => setMetodoPago(e.target.value as VentaPagoPayload['metodoPago'])}
                      className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-300 rounded-xl font-semibold outline-none"
                    >
                      <option value="pago_movil">Pago Móvil</option>
                      <option value="efectivo_usd">Efectivo ($ USD)</option>
                      <option value="efectivo_ves">Efectivo (Bs.)</option>
                      <option value="transferencia">Transferencia</option>
                      <option value="punto_venta">Punto de Venta</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Referencia (opcional)</label>
                    <input
                      type="text"
                      value={referenciaPago}
                      onChange={(e) => setReferenciaPago(e.target.value)}
                      placeholder="Últimos 4-6 dígitos"
                      className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-300 rounded-xl outline-none"
                    />
                  </div>
                </>
              )}

              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPedidoCobrar(null)}
                  className="px-4 py-2 border border-gray-300 rounded-xl font-bold text-gray-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={cobrando}
                  className="px-5 py-2 bg-krumly-red hover:bg-krumly-red-dark disabled:opacity-50 text-white rounded-xl font-extrabold cursor-pointer"
                >
                  {cobrando ? 'Procesando...' : 'Confirmar Cobro y Venta'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default PedidosPage;
