import os
import sys
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.units import mm
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, KeepTogether, HRFlowable
)
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.pdfgen import canvas

class NumberedCanvas(canvas.Canvas):
    def __init__(self, *args, **kwargs):
        super(NumberedCanvas, self).__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_page_number(num_pages)
            canvas.Canvas.showPage(self)
        canvas.Canvas.save(self)

    def draw_page_number(self, page_count):
        self.saveState()
        self.setFont("Helvetica", 8.5)
        self.setFillColor(colors.HexColor("#64748B"))
        
        # Don't draw running header/footer on page 1
        if self._pageNumber > 1:
            # Header
            self.drawString(18 * mm, 287 * mm, "Collection Diary (CMS) — User Manual (Agent & Admin)")
            self.setStrokeColor(colors.HexColor("#E2E8F0"))
            self.setLineWidth(0.5)
            self.line(18 * mm, 284 * mm, A4[0] - 18 * mm, 284 * mm)
            
            # Footer
            self.line(18 * mm, 14 * mm, A4[0] - 18 * mm, 14 * mm)
            page_text = f"Page {self._pageNumber} of {page_count}"
            self.drawRightString(A4[0] - 18 * mm, 9 * mm, page_text)
            self.drawString(18 * mm, 9 * mm, "Confidential — For Internal Field & Office Operations")
            
        self.restoreState()

def build_pdf():
    output_pdf = os.path.join(os.path.dirname(os.path.abspath(__file__)), "User_Manual_Collection_Diary.pdf")
    doc = SimpleDocTemplate(
        output_pdf,
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=20 * mm,
        bottomMargin=20 * mm
    )

    styles = getSampleStyleSheet()

    # Custom styles
    title_style = ParagraphStyle(
        'DocTitle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=24,
        leading=28,
        textColor=colors.HexColor('#0F172A'),
        alignment=1, # Center
        spaceAfter=6
    )

    subtitle_style = ParagraphStyle(
        'DocSubtitle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=12,
        leading=16,
        textColor=colors.HexColor('#2563EB'),
        alignment=1,
        spaceAfter=15
    )

    meta_style = ParagraphStyle(
        'MetaStyle',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=9.5,
        leading=13,
        textColor=colors.HexColor('#475569'),
        alignment=1,
        spaceAfter=20
    )

    h1_style = ParagraphStyle(
        'Heading1_Custom',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=14,
        leading=18,
        textColor=colors.HexColor('#0F172A'),
        spaceBefore=14,
        spaceAfter=8,
        keepWithNext=True
    )

    h2_style = ParagraphStyle(
        'Heading2_Custom',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=11,
        leading=15,
        textColor=colors.HexColor('#1E3A8A'),
        spaceBefore=10,
        spaceAfter=5,
        keepWithNext=True
    )

    body_style = ParagraphStyle(
        'Body_Custom',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=9,
        leading=13,
        textColor=colors.HexColor('#1E293B'),
        spaceAfter=5
    )

    body_bold = ParagraphStyle(
        'Body_Bold',
        parent=body_style,
        fontName='Helvetica-Bold'
    )

    step_title = ParagraphStyle(
        'StepTitle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=10,
        leading=13,
        textColor=colors.HexColor('#0F172A')
    )

    tip_text = ParagraphStyle(
        'TipText',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8.5,
        leading=12,
        textColor=colors.HexColor('#166534')
    )

    note_text = ParagraphStyle(
        'NoteText',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8.5,
        leading=12,
        textColor=colors.HexColor('#1E40AF')
    )

    table_header = ParagraphStyle(
        'TableHeader',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=8.5,
        leading=11,
        textColor=colors.white
    )

    table_cell = ParagraphStyle(
        'TableCell',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8,
        leading=11,
        textColor=colors.HexColor('#1E293B')
    )

    table_cell_bold = ParagraphStyle(
        'TableCellBold',
        parent=table_cell,
        fontName='Helvetica-Bold'
    )

    story = []

    # ==========================
    # COVER / HEADER BLOCK
    # ==========================
    badge_table = Table(
        [[Paragraph("<b>OFFICIAL CMS OPERATIONAL MANUAL</b>", ParagraphStyle('B', fontName='Helvetica-Bold', fontSize=8.5, textColor=colors.HexColor('#1E40AF'), alignment=1))]],
        colWidths=[80 * mm]
    )
    badge_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#EFF6FF')),
        ('BOX', (0,0), (-1,-1), 1, colors.HexColor('#BFDBFE')),
        ('TOPPADDING', (0,0), (-1,-1), 4),
        ('BOTTOMPADDING', (0,0), (-1,-1), 4),
        ('ALIGN', (0,0), (-1,-1), 'CENTER'),
    ]))
    badge_table.hAlign = 'CENTER'
    story.append(badge_table)
    story.append(Spacer(1, 8))

    story.append(Paragraph("Collection Diary (CMS)", title_style))
    story.append(Paragraph("Simple Step-by-Step User Manual for Field Agents &amp; Administrators", subtitle_style))
    story.append(Paragraph("Designed for everyday field collections, member ledger administration, offline reliability, and clear reporting.", meta_style))
    story.append(HRFlowable(width="100%", thickness=1, color=colors.HexColor("#CBD5E1"), spaceAfter=12))

    # ==========================
    # SECTION 1: OVERVIEW & TERMS
    # ==========================
    story.append(Paragraph("1. System Overview &amp; Basic Terms", h1_style))
    story.append(Paragraph(
        "<b>Collection Diary (CMS)</b> is a digital financial ledger designed to replace paper notebooks, passbooks, and manual registers. "
        "It lets agents collect daily deposits on the field without worrying about internet cuts, while giving administrators full visibility "
        "over members, withdrawals, reports, and audit trails.",
        body_style
    ))

    # Terms Table
    terms_data = [
        [Paragraph("Term", table_header), Paragraph("Simple Explanation", table_header), Paragraph("How It Works in App", table_header)],
        [
            Paragraph("<b>Member</b>", table_cell),
            Paragraph("A customer or account holder saving money. Each member has a unique code (e.g. <code>MEM001</code>) and name.", table_cell),
            Paragraph("Select the member to collect a deposit or view balance.", table_cell)
        ],
        [
            Paragraph("<b>Deposit</b>", table_cell),
            Paragraph("Money collected from a member and credited to their savings.", table_cell),
            Paragraph("Increases the member's wallet balance instantly.", table_cell)
        ],
        [
            Paragraph("<b>Withdrawal</b>", table_cell),
            Paragraph("Money paid out to a member from their savings (Admin only).", table_cell),
            Paragraph("Decreases member balance. App blocks payouts exceeding savings.", table_cell)
        ],
        [
            Paragraph("<b>Current Balance</b>", table_cell),
            Paragraph("Total available money: <i>(Deposits + Interest &minus; Withdrawals)</i>.", table_cell),
            Paragraph("Shown on member card, profile, and register exports.", table_cell)
        ],
        [
            Paragraph("<b>Offline Mode</b>", table_cell),
            Paragraph("Collecting money when there is zero mobile signal or Wi-Fi.", table_cell),
            Paragraph("App saves entries locally; syncs to cloud automatically when online.", table_cell)
        ],
    ]
    t_terms = Table(terms_data, colWidths=[32 * mm, 75 * mm, 67 * mm])
    t_terms.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#1E3A8A')),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#CBD5E1')),
        ('TOPPADDING', (0,0), (-1,-1), 5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 5),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, colors.HexColor('#F8FAFC')]),
    ]))
    story.append(t_terms)
    story.append(Spacer(1, 10))

    # ==========================
    # SECTION 2: FIELD AGENT GUIDE
    # ==========================
    story.append(Paragraph("2. Field Agent Daily Guide", h1_style))
    story.append(Paragraph("As a Field Agent, your primary tasks are visiting members, collecting daily deposits, and verifying cash at day's end.", body_style))

    # Agent Step 1
    s1 = [
        [Paragraph("<b>Step 1: Logging In</b>", step_title)],
        [Paragraph("Open the app on your phone, enter your <b>Username</b> and <b>Password</b> provided by the administrator, and tap <b>Sign In</b>. The app keeps you logged in so you don't have to re-enter credentials every time.", body_style)]
    ]
    t_s1 = Table(s1, colWidths=[174 * mm])
    t_s1.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#F1F5F9')),
        ('BOX', (0,0), (-1,-1), 1, colors.HexColor('#CBD5E1')),
        ('TOPPADDING', (0,0), (-1,-1), 6),
        ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ('LEFTPADDING', (0,0), (-1,-1), 10),
    ]))
    story.append(t_s1)
    story.append(Spacer(1, 6))

    # Agent Step 2
    s2 = [
        [Paragraph("<b>Step 2: Recording a Deposit (Collecting Money)</b>", step_title)],
        [Paragraph(
            "1. Tap <b>Deposit</b> on the bottom navigation bar.<br/>"
            "2. In the <b>Search Box</b>, type the member's code, full name, or phone number.<br/>"
            "3. Tap on the member from the search results. Their <b>Current Balance</b> appears instantly.<br/>"
            "4. Enter the collected <b>Deposit Amount in Rupees</b> (e.g. <code>200</code>).<br/>"
            "5. (Optional) Add a short note (e.g. <i>'Collected at shop'</i>).<br/>"
            "6. Tap <b>Save Deposit</b>. The member balance updates immediately and the entry appears in today's register below.",
            body_style
        )]
    ]
    t_s2 = Table(s2, colWidths=[174 * mm])
    t_s2.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#F8FAFC')),
        ('BOX', (0,0), (-1,-1), 1, colors.HexColor('#CBD5E1')),
        ('TOPPADDING', (0,0), (-1,-1), 6),
        ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ('LEFTPADDING', (0,0), (-1,-1), 10),
    ]))
    story.append(t_s2)
    story.append(Spacer(1, 6))

    # Agent Step 3
    s3 = [
        [Paragraph("<b>Step 3: Made a Typo? Correcting Today's Deposit</b>", step_title)],
        [Paragraph(
            "If you entered ₹500 instead of ₹50 by mistake, you can fix it immediately on the same day:<br/>"
            "&bull; Scroll down to <b>Today's Collection Register</b> at the bottom of the Deposit screen.<br/>"
            "&bull; Find the deposit row and tap <b>✏️ Edit</b>.<br/>"
            "&bull; Enter the correct amount and tap <b>Update Deposit</b>. The balance adjusts automatically across the entire app.<br/>"
            "<i>Note: Agents can only edit their own deposits made on the current date. Past dates are locked for audit safety.</i>",
            body_style
        )]
    ]
    t_s3 = Table(s3, colWidths=[174 * mm])
    t_s3.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#F8FAFC')),
        ('BOX', (0,0), (-1,-1), 1, colors.HexColor('#CBD5E1')),
        ('TOPPADDING', (0,0), (-1,-1), 6),
        ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ('LEFTPADDING', (0,0), (-1,-1), 10),
    ]))
    story.append(t_s3)
    story.append(Spacer(1, 6))

    # Agent Step 4
    s4 = [
        [Paragraph("<b>Step 4: Working in Zero-Signal Areas (Offline Mode)</b>", step_title)],
        [Paragraph(
            "&bull; If internet drops, an <b>OFFLINE</b> indicator appears at the top. <b>Do not stop working!</b><br/>"
            "&bull; Continue collecting deposits normally. The app stores entries securely inside your phone's database.<br/>"
            "&bull; When you return to network coverage, the app <b>automatically syncs</b> all offline entries to the central server.",
            body_style
        )]
    ]
    t_s4 = Table(s4, colWidths=[174 * mm])
    t_s4.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#F0FDF4')),
        ('BOX', (0,0), (-1,-1), 1, colors.HexColor('#86EFAC')),
        ('TOPPADDING', (0,0), (-1,-1), 6),
        ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ('LEFTPADDING', (0,0), (-1,-1), 10),
    ]))
    story.append(t_s4)

    story.append(PageBreak())

    # ==========================
    # SECTION 3: ADMINISTRATOR GUIDE
    # ==========================
    story.append(Paragraph("3. Administrator Guide (Office &amp; Financial Controls)", h1_style))
    story.append(Paragraph("Administrators have full authority over member profiles, payouts, report generation, corrections, and staff accounts.", body_style))

    # Admin Control A: Member Management
    a1 = [
        [Paragraph("<b>A. Adding &amp; Managing Members</b>", step_title)],
        [Paragraph(
            "&bull; Go to <b>Members Directory</b> screen.<br/>"
            "&bull; Tap <b>+ Add Member</b> (top right).<br/>"
            "&bull; Enter Member Code (e.g. <code>MEM001</code>), Full Name, 10-digit Phone Number, and Address.<br/>"
            "&bull; Tap <b>Create Member</b>. The member profile is created and immediately active.<br/>"
            "&bull; Tap any member card to view their profile, past collection history, or change status (Active/Inactive).",
            body_style
        )]
    ]
    t_a1 = Table(a1, colWidths=[174 * mm])
    t_a1.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#F8FAFC')),
        ('BOX', (0,0), (-1,-1), 1, colors.HexColor('#CBD5E1')),
        ('TOPPADDING', (0,0), (-1,-1), 6),
        ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ('LEFTPADDING', (0,0), (-1,-1), 10),
    ]))
    story.append(t_a1)
    story.append(Spacer(1, 6))

    # Admin Control B: Withdrawals
    a2 = [
        [Paragraph("<b>B. Processing Member Withdrawals (Payouts)</b>", step_title)],
        [Paragraph(
            "When a member wishes to withdraw their savings:<br/>"
            "1. Open the <b>Withdrawal</b> screen.<br/>"
            "2. Select the member. The app displays their <b>Available Balance</b> in bold.<br/>"
            "3. Enter the requested payout amount.<br/>"
            "4. <b>Safety Guard:</b> The app verifies funds. If the member has ₹500 and you request ₹700, the payout is blocked.<br/>"
            "5. Enter an optional description (e.g. <i>'Medical emergency payout'</i>) and tap <b>Process Withdrawal</b>.<br/>"
            "6. The member's balance reduces immediately, and an audit entry is generated.",
            body_style
        )]
    ]
    t_a2 = Table(a2, colWidths=[174 * mm])
    t_a2.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#F8FAFC')),
        ('BOX', (0,0), (-1,-1), 1, colors.HexColor('#CBD5E1')),
        ('TOPPADDING', (0,0), (-1,-1), 6),
        ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ('LEFTPADDING', (0,0), (-1,-1), 10),
    ]))
    story.append(t_a2)
    story.append(Spacer(1, 6))

    # Admin Control C: Past Date Corrections
    a3 = [
        [Paragraph("<b>C. Correcting Past Deposits (Direct Edit with Mandatory Reason)</b>", step_title)],
        [Paragraph(
            "Agents cannot edit past dates, but Admins can directly correct any deposit within the 12-month active window:<br/>"
            "1. Open <b>Universal Transaction History &amp; Filter</b> screen.<br/>"
            "2. Find the past deposit entry and tap <b>✏️ Edit Past Deposit</b>.<br/>"
            "3. Enter the new corrected amount.<br/>"
            "4. <b>Mandatory Reason Field:</b> Enter a clear explanation (min. 3 letters, e.g. <i>'Corrected agent entry typo after receipt check'</i>).<br/>"
            "5. Tap <b>Save Changes</b>. The member's balance and totals adjust automatically by the difference.<br/>"
            "6. A visible badge <code>✏️ Corrected: [Reason]</code> appears on the transaction card for complete audit transparency.",
            body_style
        )]
    ]
    t_a3 = Table(a3, colWidths=[174 * mm])
    t_a3.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#FEF3C7')),
        ('BOX', (0,0), (-1,-1), 1, colors.HexColor('#FDE68A')),
        ('TOPPADDING', (0,0), (-1,-1), 6),
        ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ('LEFTPADDING', (0,0), (-1,-1), 10),
    ]))
    story.append(t_a3)
    story.append(Spacer(1, 6))

    # Admin Control D: Monthly Register & Excel Export
    a4 = [
        [Paragraph("<b>D. Monthly Register &amp; Excel Export</b>", step_title)],
        [Paragraph(
            "&bull; Open <b>Monthly Register</b> and select the month (e.g. <code>2026-11</code>).<br/>"
            "&bull; The app shows a matrix with all members as rows and daily collection columns (Day 1 to 31).<br/>"
            "&bull; Tap <b>📊 Export Excel</b>. The generated Excel file includes:<br/>"
            "&nbsp;&nbsp;&bull; Daily columns with collection values.<br/>"
            "&nbsp;&nbsp;&bull; <b>Monthly Total (₹):</b> Sum of deposits for that specific month.<br/>"
            "&nbsp;&nbsp;&bull; <b>Total Avail Balance (₹):</b> Overall wallet balance of the member (including prior months and withdrawals).<br/>"
            "&nbsp;&nbsp;&bull; <b>Comment:</b> A blank column at the right end for office notes.",
            body_style
        )]
    ]
    t_a4 = Table(a4, colWidths=[174 * mm])
    t_a4.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#F8FAFC')),
        ('BOX', (0,0), (-1,-1), 1, colors.HexColor('#CBD5E1')),
        ('TOPPADDING', (0,0), (-1,-1), 6),
        ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ('LEFTPADDING', (0,0), (-1,-1), 10),
    ]))
    story.append(t_a4)
    story.append(Spacer(1, 6))

    # Admin Control E: Statements & PDF Export
    a5 = [
        [Paragraph("<b>E. Exporting Statements (CSV, Excel, PDF)</b>", step_title)],
        [Paragraph(
            "In the <b>History &amp; Filter</b> screen, set the Start Month and End Month, then choose your export format:<br/>"
            "&bull; <b>📄 CSV:</b> Raw transaction records for accounting spreadsheets.<br/>"
            "&bull; <b>📊 Excel:</b> Formatted financial tables with dates and IDs.<br/>"
            "&bull; <b>📑 PDF:</b> Printable statements with company heading, member totals, and official layout.<br/>"
            "<i>On mobile, tapping PDF allows sharing via WhatsApp/Email or tapping 'Save as PDF' directly into your Downloads folder.</i>",
            body_style
        )]
    ]
    t_a5 = Table(a5, colWidths=[174 * mm])
    t_a5.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#F8FAFC')),
        ('BOX', (0,0), (-1,-1), 1, colors.HexColor('#CBD5E1')),
        ('TOPPADDING', (0,0), (-1,-1), 6),
        ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ('LEFTPADDING', (0,0), (-1,-1), 10),
    ]))
    story.append(t_a5)

    story.append(PageBreak())

    # ==========================
    # SECTION 4: FAQS & BEST PRACTICES
    # ==========================
    story.append(Paragraph("4. Frequently Asked Questions &amp; FAQs", h1_style))

    faq1 = [
        [Paragraph("<b>Q: Why did the Monthly Register show ₹550 for a member, but the Members screen showed ₹500?</b>", body_bold)],
        [Paragraph("<b>Answer:</b> These two numbers serve two different purposes:<br/>"
                   "1. <b>Monthly Register</b> shows <b>Total Deposits</b> collected (e.g. ₹200 + ₹350 = ₹550). It only tracks money coming in.<br/>"
                   "2. <b>Members Screen</b> shows <b>Current Available Balance</b> after deducting payouts (e.g. ₹550 collected &minus; ₹50 withdrawal = ₹500 balance).<br/>"
                   "Both numbers are completely correct. The Excel export now includes both columns side-by-side for crystal clarity.", body_style)]
    ]
    t_faq1 = Table(faq1, colWidths=[174 * mm])
    t_faq1.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#F8FAFC')),
        ('BOX', (0,0), (-1,-1), 1, colors.HexColor('#E2E8F0')),
        ('TOPPADDING', (0,0), (-1,-1), 6),
        ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ('LEFTPADDING', (0,0), (-1,-1), 10),
    ]))
    story.append(t_faq1)
    story.append(Spacer(1, 6))

    faq2 = [
        [Paragraph("<b>Q: Do I ever need to manually balance or reconcile member balances?</b>", body_bold)],
        [Paragraph("<b>Answer:</b> No! The system features <b>automatic self-healing</b>. Whenever an admin views the Monthly Register or whenever data syncs, the backend automatically recalculates member balances from the raw transaction ledger and quietly fixes any drift in the background. You don't have to remember to click any balancing buttons.", body_style)]
    ]
    t_faq2 = Table(faq2, colWidths=[174 * mm])
    t_faq2.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#F8FAFC')),
        ('BOX', (0,0), (-1,-1), 1, colors.HexColor('#E2E8F0')),
        ('TOPPADDING', (0,0), (-1,-1), 6),
        ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ('LEFTPADDING', (0,0), (-1,-1), 10),
    ]))
    story.append(t_faq2)
    story.append(Spacer(1, 6))

    faq3 = [
        [Paragraph("<b>Q: What happens if an agent loses internet for hours or a whole day?</b>", body_bold)],
        [Paragraph("<b>Answer:</b> The agent can continue collecting from 100+ members without interruption. All entries are encrypted inside the phone's private database. When the phone detects an internet connection, all entries sync automatically to the cloud server.", body_style)]
    ]
    t_faq3 = Table(faq3, colWidths=[174 * mm])
    t_faq3.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#F8FAFC')),
        ('BOX', (0,0), (-1,-1), 1, colors.HexColor('#E2E8F0')),
        ('TOPPADDING', (0,0), (-1,-1), 6),
        ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ('LEFTPADDING', (0,0), (-1,-1), 10),
    ]))
    story.append(t_faq3)
    story.append(Spacer(1, 10))

    # ==========================
    # SECTION 5: ROLE COMPARISON MATRIX
    # ==========================
    story.append(Paragraph("5. Role Permissions Quick Reference", h1_style))
    matrix_data = [
        [Paragraph("Operational Activity", table_header), Paragraph("Field Agent", table_header), Paragraph("Administrator", table_header)],
        [Paragraph("Sign In &amp; Use Offline on Phone", table_cell), Paragraph("✅ Allowed", table_cell), Paragraph("✅ Allowed", table_cell)],
        [Paragraph("Collect Today's Daily Deposits", table_cell), Paragraph("✅ Allowed", table_cell), Paragraph("✅ Allowed", table_cell)],
        [Paragraph("Edit Today's Deposit (Own Entry Typo)", table_cell), Paragraph("✅ Allowed", table_cell), Paragraph("✅ Allowed", table_cell)],
        [Paragraph("Edit Past Dates' Deposits", table_cell), Paragraph("❌ <i>Blocked</i>", table_cell), Paragraph("✅ Allowed (With Reason)", table_cell)],
        [Paragraph("Add / Edit Member Profiles", table_cell), Paragraph("❌ <i>Blocked</i>", table_cell), Paragraph("✅ Allowed", table_cell)],
        [Paragraph("Process Member Withdrawals", table_cell), Paragraph("❌ <i>Blocked</i>", table_cell), Paragraph("✅ Allowed (Balance Checked)", table_cell)],
        [Paragraph("Credit Quarterly Interest", table_cell), Paragraph("❌ <i>Blocked</i>", table_cell), Paragraph("✅ Allowed", table_cell)],
        [Paragraph("Export Excel, CSV &amp; PDF Reports", table_cell), Paragraph("❌ <i>Blocked</i>", table_cell), Paragraph("✅ Allowed", table_cell)],
        [Paragraph("Add / Deactivate Staff Users", table_cell), Paragraph("❌ <i>Blocked</i>", table_cell), Paragraph("✅ Allowed", table_cell)],
        [Paragraph("System Backups &amp; Google Drive Archives", table_cell), Paragraph("❌ <i>Blocked</i>", table_cell), Paragraph("✅ Allowed", table_cell)],
    ]
    t_matrix = Table(matrix_data, colWidths=[70 * mm, 52 * mm, 52 * mm])
    t_matrix.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#0F172A')),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#CBD5E1')),
        ('TOPPADDING', (0,0), (-1,-1), 4.5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 4.5),
        ('ALIGN', (1,1), (-1,-1), 'CENTER'),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, colors.HexColor('#F8FAFC')]),
    ]))
    story.append(t_matrix)
    story.append(Spacer(1, 14))

    # Support Callout
    support_box = [
        [Paragraph("<b>💡 Daily Best Practice:</b> Field agents should open the Dashboard at the end of every collection round to verify their cash-in-hand against the total shown. Admins should export the Monthly Register at the end of each billing cycle for archive records.", tip_text)]
    ]
    t_support = Table(support_box, colWidths=[174 * mm])
    t_support.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), colors.HexColor('#F0FDF4')),
        ('BOX', (0,0), (-1,-1), 1, colors.HexColor('#86EFAC')),
        ('TOPPADDING', (0,0), (-1,-1), 7),
        ('BOTTOMPADDING', (0,0), (-1,-1), 7),
        ('LEFTPADDING', (0,0), (-1,-1), 10),
    ]))
    story.append(t_support)

    doc.build(story, canvasmaker=NumberedCanvas)
    print(f"PDF successfully generated at: {output_pdf}")

if __name__ == "__main__":
    build_pdf()
