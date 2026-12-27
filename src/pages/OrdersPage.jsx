import OrdersManager from '../components/OrdersManager';

export default function OrdersPage() {
  return (
    <div className="bg-slate-50">
      <section className="border-b border-slate-200/70 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-blue-600">
            Order history
          </p>
          <h1 className="mt-1.5 text-3xl font-extrabold tracking-[-0.03em] text-slate-900 sm:text-4xl">
            Print orders
          </h1>
          <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-slate-500">
            Every saved job lives here. Track what is pending or printing, mark orders complete,
            review costs, search past jobs and print your favourites again.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <OrdersManager />
      </section>
    </div>
  );
}
