from fpdf import FPDF
import os


class CustomPDF(FPDF):
    def setup_fonts(self, app_root=None):
        root = app_root or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        font_dir = os.path.join(root, 'static', 'fonts')
        dejavu = os.path.join(font_dir, 'DejaVuSans.ttf')
        noto = os.path.join(font_dir, 'NotoSans-Regular.ttf')
        if os.path.exists(dejavu):
            self.add_font('DejaVu', fname=dejavu)
        if os.path.exists(noto):
            self.add_font('NotoSans', fname=noto)

    def header(self):
        self.set_font('DejaVu', size=12)
        self.cell(0, 10, 'Translation Document', align='C', new_x='LMARGIN', new_y='NEXT')

    def footer(self):
        self.set_y(-15)
        self.set_font('DejaVu', size=8)
        self.cell(0, 10, f'Page {self.page_no()}', align='C')


def create_pdf(translated_text, source_lang, target_lang, output_dir='output'):
    os.makedirs(output_dir, exist_ok=True)
    pdf = CustomPDF()
    pdf.setup_fonts()
    pdf.add_page()
    pdf.set_font('DejaVu', size=12)
    pdf.multi_cell(0, 10, f'Translated from {source_lang} to {target_lang}:\n\n{translated_text}')

    pdf_output_path = os.path.join(output_dir, f'translation_{source_lang}_to_{target_lang}.pdf')
    pdf.output(pdf_output_path)
    return pdf_output_path
