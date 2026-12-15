interface LegalNotesProps {
  title: string;
  paragraphs: string[];
  items?: string[];
}

export default function LegalNotes({ title, paragraphs, items }: LegalNotesProps) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="font-[Cormorant_Garamond_Variable] text-3xl">{title}</h2>
      {paragraphs.map((paragraph, index) => (
        <p key={index} className="font-light leading-relaxed">
          {paragraph}
        </p>
      ))}
      {items && items.length > 0 && (
        <ul className="list-disc pl-5 flex flex-col gap-2 font-light leading-relaxed">
          {items.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
