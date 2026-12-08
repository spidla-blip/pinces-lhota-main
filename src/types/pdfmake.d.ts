declare module 'pdfmake/build/pdfmake' {
  interface PdfMakeOutput {
    download(filename: string): Promise<void>;
  }

  interface PdfMake {
    addVirtualFileSystem(vfs: Record<string, string>): void;
    createPdf(definition: object): PdfMakeOutput;
  }

  const pdfMake: PdfMake;
  export default pdfMake;
}

declare module 'pdfmake/build/vfs_fonts' {
  const vfs: Record<string, string>;
  export default vfs;
}
