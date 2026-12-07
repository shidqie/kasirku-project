import { Badge } from "./Badge";
import { Card, CardContent, CardDescription, CardTitle } from "./Card";

interface PagePlaceholderProps {
  title: string;
  fileName: string;
}

// TODO: implementasi fitur mengikuti halaman yang memakai komponen ini.
export function PagePlaceholder({ title, fileName }: PagePlaceholderProps) {
  return (
    <Card>
      <CardContent className="p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="text-lg">{title}</CardTitle>
            <CardDescription>
              Halaman ini masih dalam persiapan.
            </CardDescription>
          </div>
          <Badge tone="info">Segera</Badge>
        </div>
        {import.meta.env.DEV && (
          <p className="font-mono-label mt-4 text-xs text-app-muted">
            File: {fileName}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
