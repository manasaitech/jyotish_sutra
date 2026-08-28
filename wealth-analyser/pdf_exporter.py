import os
from datetime import datetime

try:
    from reportlab.lib.pagesizes import letter
    from reportlab.lib import colors
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    REPORTLAB_AVAILABLE = True
except ImportError:
    REPORTLAB_AVAILABLE = False

class PDFExporter:
    @staticmethod
    def export_report(file_path, data, report_text, local_projection=None):
        """
        Exports the financial report to a PDF. If reportlab is not available,
        it falls back to a clean text/markdown export.
        """
        if not REPORTLAB_AVAILABLE:
            return PDFExporter._export_txt_fallback(file_path, data, report_text, local_projection)

        try:
            doc = SimpleDocTemplate(
                file_path,
                pagesize=letter,
                rightMargin=54,
                leftMargin=54,
                topMargin=54,
                bottomMargin=54
            )
            
            styles = getSampleStyleSheet()
            
            # Custom Styles for Financial Report Theme (Vedic Kesari / Dark Navy theme)
            title_style = ParagraphStyle(
                'ReportTitle',
                parent=styles['Heading1'],
                fontName='Helvetica-Bold',
                fontSize=24,
                leading=28,
                textColor=colors.HexColor('#7A3E0B'),
                spaceAfter=12
            )
            
            h1_style = ParagraphStyle(
                'SectionHeader',
                parent=styles['Heading2'],
                fontName='Helvetica-Bold',
                fontSize=16,
                leading=20,
                textColor=colors.HexColor('#E67E22'),
                spaceBefore=14,
                spaceAfter=8,
                keepWithNext=True
            )

            body_style = ParagraphStyle(
                'ReportBody',
                parent=styles['Normal'],
                fontName='Helvetica',
                fontSize=10,
                leading=14,
                textColor=colors.HexColor('#2D2A26'),
                spaceAfter=8
            )

            bold_body_style = ParagraphStyle(
                'ReportBodyBold',
                parent=body_style,
                fontName='Helvetica-Bold'
            )

            disclaimer_style = ParagraphStyle(
                'ReportDisclaimer',
                parent=styles['Italic'],
                fontName='Helvetica-Oblique',
                fontSize=8,
                leading=12,
                textColor=colors.HexColor('#6E6558'),
                spaceBefore=20,
                spaceAfter=10
            )

            story = []

            # 1. Header & Title
            story.append(Paragraph("WEALTH ANALYSER REPORT", title_style))
            story.append(Paragraph(f"Generated on: {datetime.now().strftime('%d %B %Y at %I:%M %p')}", body_style))
            story.append(Spacer(1, 15))

            # 2. Personal Snapshot
            story.append(Paragraph("1. Personal Profile & Input Summary", h1_style))
            personal = data.get("personal", {})
            income = data.get("income", {})
            expenses = data.get("expenses", {})
            assets = data.get("assets", {})
            debts = data.get("debts", {})

            profile_data = [
                [Paragraph("<b>Age:</b>", body_style), Paragraph(str(personal.get("current_age", "-")), body_style),
                 Paragraph("<b>Retirement Target:</b>", body_style), Paragraph(str(personal.get("retirement_age", "-")), body_style)],
                [Paragraph("<b>Occupation:</b>", body_style), Paragraph(str(personal.get("occupation", "-")), body_style),
                 Paragraph("<b>Marital Status:</b>", body_style), Paragraph(str(personal.get("marital_status", "-")), body_style)],
                [Paragraph("<b>Country:</b>", body_style), Paragraph(str(personal.get("country", "-")), body_style),
                 Paragraph("<b>Dependents:</b>", body_style), Paragraph(str(personal.get("dependents", "-")), body_style)]
            ]
            
            t_profile = Table(profile_data, colWidths=[100, 150, 120, 130])
            t_profile.setStyle(TableStyle([
                ('ALIGN', (0,0), (-1,-1), 'LEFT'),
                ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
                ('BOTTOMPADDING', (0,0), (-1,-1), 4),
            ]))
            story.append(t_profile)
            story.append(Spacer(1, 15))

            # 3. Financial Statistics
            story.append(Paragraph("2. Financial Snapshot", h1_style))
            
            # Formulate Snapshot statistics
            surplus = float(income.get("monthly_take_home", 0)) - float(expenses.get("total_monthly_expenses", 0))
            savings_rate = (surplus / float(income.get("monthly_take_home", 1)) * 100) if float(income.get("monthly_take_home", 0)) > 0 else 0
            net_worth = float(assets.get("total_assets", 0)) - float(debts.get("total_outstanding_debt", 0))

            stats_data = [
                [Paragraph("<b>Monthly Take-home:</b>", body_style), Paragraph(f"₹{income.get('monthly_take_home', '0')}", body_style)],
                [Paragraph("<b>Monthly Expenses:</b>", body_style), Paragraph(f"₹{expenses.get('total_monthly_expenses', '0')}", body_style)],
                [Paragraph("<b>Monthly Surplus:</b>", body_style), Paragraph(f"₹{int(surplus)}", bold_body_style)],
                [Paragraph("<b>Savings Rate:</b>", body_style), Paragraph(f"{savings_rate:.1f}%", bold_body_style)],
                [Paragraph("<b>Total Assets:</b>", body_style), Paragraph(f"₹{assets.get('total_assets', '0')}", body_style)],
                [Paragraph("<b>Total Outstanding Debt:</b>", body_style), Paragraph(f"₹{debts.get('total_outstanding_debt', '0')}", body_style)],
                [Paragraph("<b>Estimated Net Worth:</b>", body_style), Paragraph(f"₹{int(net_worth)}", bold_body_style)]
            ]
            t_stats = Table(stats_data, colWidths=[180, 320])
            t_stats.setStyle(TableStyle([
                ('ALIGN', (0,0), (-1,-1), 'LEFT'),
                ('BOTTOMPADDING', (0,0), (-1,-1), 4),
                ('LINEBELOW', (0,0), (-1,-1), 0.5, colors.HexColor('#E9DFC8')),
            ]))
            story.append(t_stats)
            story.append(Spacer(1, 20))

            # 4. 20-Year Projections Table
            if local_projection:
                story.append(Paragraph("3. 20-Year Financial Projection Table", h1_style))
                story.append(Paragraph("Below are the projected values calculated based on your expected (Base Case) assumptions.", body_style))
                
                table_headers = [
                    Paragraph("<b>Yr</b>", bold_body_style),
                    Paragraph("<b>Age</b>", bold_body_style),
                    Paragraph("<b>Income</b>", bold_body_style),
                    Paragraph("<b>Expenses</b>", bold_body_style),
                    Paragraph("<b>Savings</b>", bold_body_style),
                    Paragraph("<b>Investments</b>", bold_body_style),
                    Paragraph("<b>Debt</b>", bold_body_style),
                    Paragraph("<b>Net Worth</b>", bold_body_style),
                ]
                
                table_rows = [table_headers]
                for item in local_projection[:20]: # capped to 20 years
                    table_rows.append([
                        Paragraph(str(item["year"]), body_style),
                        Paragraph(str(item["age"]), body_style),
                        Paragraph(f"₹{item['income']:,}", body_style),
                        Paragraph(f"₹{item['expenses']:,}", body_style),
                        Paragraph(f"₹{item['savings']:,}", body_style),
                        Paragraph(f"₹{item['investments']:,}", body_style),
                        Paragraph(f"₹{item['debt']:,}", body_style),
                        Paragraph(f"₹{item['net_worth']:,}", bold_body_style),
                    ])

                t_projection = Table(table_rows, colWidths=[25, 35, 65, 65, 65, 80, 65, 100])
                t_projection.setStyle(TableStyle([
                    ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#FFF3E6')),
                    ('ALIGN', (0,0), (-1,-1), 'LEFT'),
                    ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#E9DFC8')),
                    ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, colors.HexColor('#FAF8F3')]),
                    ('BOTTOMPADDING', (0,0), (-1,-1), 4),
                    ('TOPPADDING', (0,0), (-1,-1), 4),
                ]))
                story.append(t_projection)
                story.append(PageBreak())

            # 5. Detailed AI Report
            story.append(Paragraph("4. Financial Analysis & Wealth Recommendations", h1_style))
            # Split by newlines and print paragraphs
            for line in report_text.split('\n'):
                line = line.strip()
                if not line:
                    story.append(Spacer(1, 4))
                    continue
                if line.startswith('### '):
                    story.append(Paragraph(line.replace('### ', ''), ParagraphStyle('H3Style', parent=h1_style, fontSize=12, leading=14)))
                elif line.startswith('## '):
                    story.append(Paragraph(line.replace('## ', ''), ParagraphStyle('H2Style', parent=h1_style, fontSize=14, leading=16)))
                elif line.startswith('# '):
                    story.append(Paragraph(line.replace('# ', ''), h1_style))
                elif line.startswith('> '):
                    story.append(Paragraph(line.replace('> ', ''), ParagraphStyle('QuoteStyle', parent=body_style, leftIndent=12, textColor=colors.HexColor('#7A3E0B'))))
                else:
                    story.append(Paragraph(line, body_style))

            # 6. Disclaimer
            story.append(Spacer(1, 20))
            disclaimer_text = (
                "<b>Disclaimer:</b> Wealth Analyser is an educational financial-planning and projection tool, "
                "not a licensed financial advisor. The output and report generated are estimates based on your provided "
                "assumptions and standard compound growth math, and should not be treated as guaranteed financial or investment advice."
            )
            story.append(Paragraph(disclaimer_text, disclaimer_style))

            doc.build(story)
            return True, "Report successfully exported to PDF."
        except Exception as e:
            return False, f"Failed to compile PDF: {str(e)}"

    @staticmethod
    def _export_txt_fallback(file_path, data, report_text, local_projection):
        """
        Fallback method that writes a cleanly formatted markdown text file if ReportLab is missing.
        """
        try:
            # Change extension to .md for better readability
            base, _ = os.path.splitext(file_path)
            md_path = base + ".md"
            
            with open(md_path, "w", encoding="utf-8") as f:
                f.write(f"# WEALTH ANALYSER REPORT\n")
                f.write(f"Generated on: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}\n\n")
                
                # Profile
                personal = data.get("personal", {})
                f.write("## 1. Personal Profile\n")
                f.write(f"- **Age**: {personal.get('current_age', '-')}\n")
                f.write(f"- **Retirement Target Age**: {personal.get('retirement_age', '-')}\n")
                f.write(f"- **Marital Status**: {personal.get('marital_status', '-')}\n")
                f.write(f"- **Occupation**: {personal.get('occupation', '-')}\n\n")
                
                # Snapshot
                income = data.get("income", {})
                expenses = data.get("expenses", {})
                assets = data.get("assets", {})
                debts = data.get("debts", {})
                
                surplus = float(income.get("monthly_take_home", 0)) - float(expenses.get("total_monthly_expenses", 0))
                savings_rate = (surplus / float(income.get("monthly_take_home", 1)) * 100) if float(income.get("monthly_take_home", 0)) > 0 else 0
                net_worth = float(assets.get("total_assets", 0)) - float(debts.get("total_outstanding_debt", 0))
                
                f.write("## 2. Financial Snapshot\n")
                f.write(f"- **Monthly Income**: ₹{income.get('monthly_take_home', '0')}\n")
                f.write(f"- **Monthly Expenses**: ₹{expenses.get('total_monthly_expenses', '0')}\n")
                f.write(f"- **Monthly Surplus**: ₹{int(surplus)}\n")
                f.write(f"- **Savings Rate**: {savings_rate:.1f}%\n")
                f.write(f"- **Total Current Assets**: ₹{assets.get('total_assets', '0')}\n")
                f.write(f"- **Total Outstanding Debt**: ₹{debts.get('total_outstanding_debt', '0')}\n")
                f.write(f"- **Estimated Net Worth**: ₹{int(net_worth)}\n\n")

                # Table
                if local_projection:
                    f.write("## 3. 20-Year Projections Table\n")
                    f.write("| Year | Age | Income | Expenses | Savings | Investments | Debt | Net Worth |\n")
                    f.write("| --- | --- | --- | --- | --- | --- | --- | --- |\n")
                    for item in local_projection:
                        f.write(f"| {item['year']} | {item['age']} | ₹{item['income']:,} | ₹{item['expenses']:,} | ₹{item['savings']:,} | ₹{item['investments']:,} | ₹{item['debt']:,} | ₹{item['net_worth']:,} |\n")
                    f.write("\n")

                # AI text
                f.write("## 4. Financial Planning & Wealth Analysis Report\n")
                f.write(report_text)
                
                # Disclaimer
                f.write("\n\n---\n")
                f.write("**Disclaimer:** Wealth Analyser is an educational financial-planning and projection tool, not a licensed financial advisor. ")
                f.write("The output and report generated are estimates based on your provided assumptions and standard compound growth math, ")
                f.write("and should not be treated as guaranteed financial or investment advice.\n")

            return True, f"Report successfully exported as Markdown text file at {md_path} (ReportLab was unavailable)."
        except Exception as e:
            return False, f"Failed to export report: {str(e)}"
