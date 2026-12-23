import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Camera, FileText, Image as ImageIcon, LoaderCircle, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { IMAGE_ACCEPT, proofProblem } from './proof';

export interface ProofUploadProps {
  ready: boolean;
  pending: boolean;
  error: string;
  onSubmit: (file: File) => void;
  /** Called when the attached file changes, so an earlier sending error is cleared. */
  onFileChange: () => void;
}

const OPTION = 'border rounded-xl min-h-[52px] px-3 py-3 flex items-center gap-3 text-sm font-medium cursor-pointer bg-card has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring';

export function ProofUpload({ ready, pending, error, onSubmit, onFileChange }: ProofUploadProps) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [problem, setProblem] = useState('');
  const replaceInput = useRef<HTMLInputElement>(null);

  // The preview address belongs to the browser and must be released when the file changes.
  useEffect(() => {
    if (!file) { setPreview(''); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0];
    event.target.value = '';
    if (!chosen) return;
    const reason = proofProblem(chosen);
    setProblem(reason ?? '');
    onFileChange();
    if (!reason) setFile(chosen);
  }

  return (
    <section aria-labelledby="proof-title" className="space-y-3">
      <h2 id="proof-title" className="font-semibold text-base">Envie o comprovativo de pagamento</h2>
      <input ref={replaceInput} type="file" className="sr-only" tabIndex={-1} aria-hidden="true" accept={`${IMAGE_ACCEPT},application/pdf`} onChange={choose} />
      {file ? (
        <div className="border rounded-xl p-3 space-y-3">
          {file.type === 'application/pdf' ? (
            <a className="flex items-center gap-3 text-sm underline" href={preview} target="_blank" rel="noopener noreferrer">
              <FileText className="w-8 h-8 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="truncate">{file.name}</span>
            </a>
          ) : (
            preview && <img src={preview} alt="Pré-visualização do comprovativo" className="w-full max-h-72 object-contain rounded-lg bg-muted" />
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" className="h-11" disabled={pending} onClick={() => replaceInput.current?.click()}>Substituir</Button>
            <Button type="button" variant="outline" className="h-11" disabled={pending} onClick={() => { setFile(null); onFileChange(); }}>Remover</Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-2">
          <label className={OPTION}>
            <Camera className="w-5 h-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            Tirar uma fotografia
            <input type="file" className="sr-only" accept="image/*" capture="environment" onChange={choose} />
          </label>
          <label className={OPTION}>
            <ImageIcon className="w-5 h-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            Escolher uma imagem da galeria
            <input type="file" className="sr-only" accept={IMAGE_ACCEPT} onChange={choose} />
          </label>
          <label className={OPTION}>
            <FileText className="w-5 h-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            Anexar um ficheiro PDF
            <input type="file" className="sr-only" accept="application/pdf" onChange={choose} />
          </label>
          <p className="text-xs text-muted-foreground">JPG, JPEG, PNG, WEBP ou PDF, até 10 MB.</p>
        </div>
      )}
      {(problem || error) && <p role="alert" className="text-sm text-destructive">{problem || error}</p>}
      {!ready && <p className="text-xs text-muted-foreground">Escolha primeiro a carteira móvel que utilizou.</p>}
      <Button type="button" className="w-full h-auto min-h-[52px] rounded-xl py-3 font-semibold whitespace-normal leading-5" disabled={!file || !ready || pending} onClick={() => file && onSubmit(file)}>
        {pending ? <LoaderCircle className="w-5 h-5 shrink-0 animate-spin" aria-hidden="true" /> : <Upload className="w-5 h-5 shrink-0" aria-hidden="true" />}
        {pending ? 'A enviar o comprovativo…' : 'Enviar comprovativo de pagamento'}
      </Button>
    </section>
  );
}
