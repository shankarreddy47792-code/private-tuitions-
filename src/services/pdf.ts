import PDFDocument from 'pdfkit';

interface ChapterItem {
  chapter: string;
  summary: string;
  body: string;
}

export async function generateWatermarkedEbookPdf(params: {
  title: string;
  author: string;
  category: string;
  description: string;
  chaptersJson: string;
  buyerName: string;
  buyerEmail: string;
  receiptNumber: string;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 54,
      bufferPages: true,
      info: {
        Title: params.title,
        Author: params.author,
        Subject: `PrivateTuitions Licensed Edition for ${params.buyerEmail}`,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    let chapters: ChapterItem[] = [];
    try {
      chapters = JSON.parse(params.chaptersJson) as ChapterItem[];
    } catch {
      chapters = [];
    }

    // Cover page
    doc
      .font('Helvetica-Bold')
      .fontSize(11)
      .fillColor('#1E40AF')
      .text(`PRIVATETUITIONS EDITION  ·  ${params.category.toUpperCase()}`, { align: 'left' });

    doc.moveDown(2.5);
    doc.font('Times-Bold').fontSize(30).fillColor('#0F172A').text(params.title, {
      align: 'left',
      lineGap: 6,
    });

    doc.moveDown(0.8);
    doc.font('Helvetica').fontSize(14).fillColor('#475569').text(`By ${params.author}`);

    doc.moveDown(2);
    doc
      .font('Helvetica')
      .fontSize(12)
      .fillColor('#334155')
      .text(params.description, { lineGap: 5 });

    doc.moveDown(3);
    doc
      .rect(54, doc.y, 487, 74)
      .fillAndStroke('#F8FAFC', '#CBD5E1');
    const boxTop = doc.y + 14;
    doc
      .font('Helvetica-Bold')
      .fontSize(10)
      .fillColor('#0F172A')
      .text('LICENSED DIGITAL COPY', 70, boxTop);
    doc
      .font('Helvetica')
      .fontSize(10)
      .fillColor('#475569')
      .text(`Issued to: ${params.buyerName} (${params.buyerEmail})`, 70, boxTop + 18)
      .text(`Receipt Reference: ${params.receiptNumber}  ·  Personal Educational License`, 70, boxTop + 34);

    // Chapters
    for (const ch of chapters) {
      doc.addPage();
      doc.font('Times-Bold').fontSize(20).fillColor('#0F172A').text(ch.chapter);
      doc.moveDown(0.4);
      doc.font('Helvetica-Oblique').fontSize(11).fillColor('#1E40AF').text(ch.summary);
      doc.moveDown(1);
      doc.font('Helvetica').fontSize(11.5).fillColor('#1E293B').text(ch.body, {
        align: 'left',
        lineGap: 6,
      });
    }

    // Stamp watermark & footer on every page
    const range = doc.bufferedPageRange();
    const watermarkText = `PrivateTuitions · Licensed to ${params.buyerEmail} · ${params.receiptNumber}`;
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(i);
      doc.save();
      doc.opacity(0.08);
      doc.translate(297, 420);
      doc.rotate(-35);
      doc.font('Helvetica-Bold').fontSize(16).fillColor('#0F172A').text(watermarkText, -220, 0, {
        width: 440,
        align: 'center',
      });
      doc.restore();

      doc.save();
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor('#64748B')
        .text(
          `${watermarkText}   |   Page ${i + 1} of ${range.count}`,
          54,
          790,
          { width: 487, align: 'center' }
        );
      doc.restore();
    }

    doc.end();
  });
}
