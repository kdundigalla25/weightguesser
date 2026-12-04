"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ObjectImage } from "@/components/object-image";
import { createClient } from "@/lib/supabase/client";
import { formatWeight, toGrams, UNITS, type Unit } from "@/lib/units";
import { useTRPC } from "@/trpc/client";

const BUCKET = "object-images";

export default function AdminPage() {
  const trpc = useTRPC();
  const me = useQuery(trpc.profile.me.queryOptions());

  if (me.isPending) return <div className="card h-64 animate-pulse" />;
  if (me.error) return <p className="text-red-600">{me.error.message}</p>;
  if (!me.data.isAdmin)
    return (
      <div className="card">
        <h1 className="text-xl font-bold">Admins only</h1>
        <p className="mt-2 text-stone-600">
          To make yourself an admin, run this in the Supabase SQL editor:
        </p>
        <pre className="mt-2 overflow-x-auto rounded-lg bg-stone-100 p-3 text-sm">
          {`update profiles set is_admin = true where id = '${me.data.id}';`}
        </pre>
      </div>
    );

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-bold">Admin: object catalog</h1>
      <div className="grid gap-6 md:grid-cols-2">
        <NewObjectForm />
        <NewCategoryForm />
      </div>
      <ObjectList />
    </div>
  );
}

function NewCategoryForm() {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const create = useMutation(
    trpc.category.create.mutationOptions({
      onSuccess: () => {
        setName("");
        qc.invalidateQueries({ queryKey: trpc.category.list.queryKey() });
      },
    }),
  );
  return (
    <form className="card space-y-3 self-start" onSubmit={(e) => { e.preventDefault(); create.mutate({ name }); }}>
      <h2 className="text-lg font-semibold">New category</h2>
      <input className="input" placeholder="e.g. Sports" value={name} onChange={(e) => setName(e.target.value)} required />
      <button className="btn w-full" disabled={create.isPending}>Add category</button>
      {create.error && <p className="text-sm text-red-600">{create.error.message}</p>}
    </form>
  );
}

function NewObjectForm() {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const categories = useQuery(trpc.category.list.queryOptions());
  const [form, setForm] = useState({ name: "", description: "", weight: "", unit: "g" as Unit, dimensions: "" });
  const [file, setFile] = useState<File | null>(null);
  const [catIds, setCatIds] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = useMutation(
    trpc.object.create.mutationOptions({
      onSuccess: () => {
        setForm({ name: "", description: "", weight: "", unit: "g", dimensions: "" });
        setFile(null);
        setCatIds([]);
        qc.invalidateQueries({ queryKey: trpc.object.list.queryKey() });
        qc.invalidateQueries({ queryKey: trpc.category.list.queryKey() });
      },
    }),
  );

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!file) return setError("Choose an image.");
    const weight = Number(form.weight);
    if (!(weight > 0)) return setError("Weight must be greater than 0.");

    // 1) Upload the image to Supabase Storage.
    setUploading(true);
    const supabase = createClient();
    const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const path = `${crypto.randomUUID()}.${ext}`;
    const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type });
    setUploading(false);
    if (upErr) return setError(`Upload failed: ${upErr.message}`);
    const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);

    // 2) Save the object row through tRPC.
    create.mutate({
      name: form.name,
      description: form.description || null,
      actualWeightGrams: Math.round(toGrams(weight, form.unit) * 100) / 100,
      dimensionsCm: form.dimensions || null,
      asset2dUrl: data.publicUrl,
      categoryIds: catIds,
    });
  }

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm({ ...form, [k]: e.target.value });

  return (
    <form className="card space-y-3" onSubmit={onSubmit}>
      <h2 className="text-lg font-semibold">New object</h2>
      <input className="input" placeholder="Name" value={form.name} onChange={set("name")} required />
      <input className="input" placeholder="Description / material hint (optional)" value={form.description} onChange={set("description")} />
      <div className="flex gap-2">
        <input className="input" type="number" step="any" min={0} placeholder="True weight" value={form.weight} onChange={set("weight")} required />
        <select className="input !w-24" value={form.unit} onChange={set("unit")}>
          {Object.keys(UNITS).map((u) => <option key={u}>{u}</option>)}
        </select>
      </div>
      <input className="input" placeholder="Dimensions in cm, e.g. 26 x 26 x 5 (optional)" value={form.dimensions} onChange={set("dimensions")} />
      <input className="input" type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} required />
      <fieldset className="flex flex-wrap gap-2">
        {categories.data?.map((c) => (
          <label key={c.id} className={`cursor-pointer rounded-full border px-3 py-1 text-sm ${catIds.includes(c.id) ? "border-brand bg-orange-50" : "border-stone-300"}`}>
            <input type="checkbox" className="sr-only" checked={catIds.includes(c.id)}
              onChange={(e) => setCatIds(e.target.checked ? [...catIds, c.id] : catIds.filter((x) => x !== c.id))} />
            {c.name}
          </label>
        ))}
      </fieldset>
      <button className="btn w-full" disabled={uploading || create.isPending}>
        {uploading ? "Uploading image…" : create.isPending ? "Saving…" : "Add object"}
      </button>
      {(error || create.error) && <p className="text-sm text-red-600">{error ?? create.error?.message}</p>}
    </form>
  );
}

function ObjectList() {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const list = useQuery(trpc.object.list.queryOptions({ page, pageSize: 20 }));
  const del = useMutation(
    trpc.object.delete.mutationOptions({
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: trpc.object.list.queryKey() });
        qc.invalidateQueries({ queryKey: trpc.category.list.queryKey() });
      },
    }),
  );

  if (list.isPending) return <div className="card h-48 animate-pulse" />;
  if (list.error) return <p className="text-red-600">{list.error.message}</p>;
  const pages = Math.max(1, Math.ceil(list.data.total / list.data.pageSize));

  return (
    <section className="card">
      <h2 className="text-lg font-semibold">Catalog ({list.data.total} objects)</h2>
      {del.error && <p className="mt-2 text-sm text-red-600">{del.error.message}</p>}
      <ul className="mt-4 divide-y">
        {list.data.items.map((o) => (
          <li key={o.id} className="flex items-center gap-3 py-2">
            <ObjectImage src={o.asset2dUrl} alt={o.name} className="h-12 w-12 rounded bg-stone-100" />
            <div className="mr-auto">
              <p className="font-medium">{o.name}</p>
              <p className="text-sm text-stone-500">
                {formatWeight(o.actualWeightGrams)} · {o.categories.map((c) => c.name).join(", ") || "no category"}
              </p>
            </div>
            <button className="text-sm text-stone-500 hover:text-red-600" disabled={del.isPending}
              onClick={() => confirmDelete(o.name) && del.mutate({ id: o.id })}>
              Delete
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex items-center justify-between text-sm">
        <button className="btn-ghost !py-1" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
        <span>Page {page} of {pages}</span>
        <button className="btn-ghost !py-1" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
      </div>
    </section>
  );
}

function confirmDelete(name: string) {
  return window.confirm(`Delete "${name}"?`);
}
