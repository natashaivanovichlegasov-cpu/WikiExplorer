import { useState } from 'react';
import { X } from 'lucide-react';
import { MAX_FOLDER_NAME_LEN, type WikiArticle, type WikiFolder } from '../types/wiki';

interface FolderNameDialogProps {
  title: string;
  initialName?: string;
  confirmLabel: string;
  onConfirm: (name: string) => Promise<void>;
  onClose: () => void;
}

export function FolderNameDialog({
  title,
  initialName = '',
  confirmLabel,
  onConfirm,
  onClose,
}: FolderNameDialogProps) {
  const [name, setName] = useState(initialName);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) {
      setError('Informe um nome para a pasta.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm(clean);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar pasta.');
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6"
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-base font-semibold text-slate-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <label className="block text-xs font-medium text-slate-600 mb-1.5">Nome da pasta</label>
        <input
          type="text"
          autoFocus
          required
          maxLength={MAX_FOLDER_NAME_LEN}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex: Arquitetura"
          className="w-full px-3 py-2 text-sm border border-slate-200 rounded focus:outline-none focus:border-[#0067C0]"
        />
        {error && <p className="mt-2 text-xs text-red-700">{error}</p>}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-1.5 text-xs font-medium text-white bg-[#0067C0] hover:bg-[#005A9E] rounded cursor-pointer disabled:opacity-60"
          >
            {submitting ? 'Salvando...' : confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
}

interface MoveTargetDialogProps {
  title: string;
  currentParentId: string;
  folders: WikiFolder[];
  excludeFolderId?: string;
  onConfirm: (targetFolderId: string) => Promise<void>;
  onClose: () => void;
}

export function MoveTargetDialog({
  title,
  currentParentId,
  folders,
  excludeFolderId,
  onConfirm,
  onClose,
}: MoveTargetDialogProps) {
  const [targetId, setTargetId] = useState(currentParentId);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isDescendant = (candidateId: string, ancestorId?: string): boolean => {
    if (!ancestorId) return false;
    let cursor = candidateId;
    while (cursor !== 'root') {
      if (cursor === ancestorId) return true;
      const found = folders.find((f) => f.id === cursor);
      cursor = found ? found.parentId : 'root';
    }
    return false;
  };

  const validTargets = folders.filter((f) => !isDescendant(f.id, excludeFolderId));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm(targetId);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao mover item.');
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6"
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-base font-semibold text-slate-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <label className="block text-xs font-medium text-slate-600 mb-1.5">
          Selecione a pasta de destino
        </label>
        <select
          value={targetId}
          onChange={(e) => setTargetId(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-slate-200 rounded bg-white focus:outline-none focus:border-[#0067C0]"
        >
          <option value="root">Wiki (Raiz)</option>
          {validTargets.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>

        {error && <p className="mt-2 text-xs text-red-700">{error}</p>}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-1.5 text-xs font-medium text-white bg-[#0067C0] hover:bg-[#005A9E] rounded cursor-pointer disabled:opacity-60"
          >
            {submitting ? 'Movendo...' : 'Mover'}
          </button>
        </div>
      </form>
    </div>
  );
}

interface ConfirmDeleteDialogProps {
  itemType: 'folder' | 'article';
  folder?: WikiFolder;
  article?: WikiArticle;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}

export function ConfirmDeleteDialog({
  itemType,
  folder,
  article,
  onConfirm,
  onClose,
}: ConfirmDeleteDialogProps) {
  const [submitting, setSubmitting] = useState(false);

  const handleDelete = async () => {
    setSubmitting(true);
    try {
      await onConfirm();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6">
        <h2 className="font-display text-base font-semibold text-slate-900 mb-2">
          {itemType === 'folder' ? 'Excluir pasta?' : 'Excluir artigo?'}
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed mb-5">
          {itemType === 'folder'
            ? `Tem certeza que deseja excluir a pasta "${folder?.name}" e todas as subpastas e artigos contidos nela? Esta ação não pode ser desfeita.`
            : `Tem certeza que deseja excluir o artigo "${article?.title}" e todo o seu histórico de revisões? Esta ação não pode ser desfeita.`}
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={submitting}
            className="px-4 py-1.5 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded cursor-pointer disabled:opacity-60"
          >
            {submitting ? 'Excluindo...' : 'Excluir permanentemente'}
          </button>
        </div>
      </div>
    </div>
  );
}
