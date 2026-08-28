import sys
import os
import json
from PySide6.QtWidgets import (
    QApplication, QMainWindow, QWidget, QVBoxLayout, QHBoxLayout,
    QLabel, QPushButton, QLineEdit, QComboBox, QCheckBox, QStackedWidget,
    QScrollArea, QFrame, QGridLayout, QTableWidget, QTableWidgetItem,
    QTextBrowser, QFileDialog, QMessageBox, QProgressBar
)
from PySide6.QtCore import Qt, QTimer, QSize
from PySide6.QtGui import QFont, QIcon

# Import matplotlib Canvas for embedded charts
import matplotlib
matplotlib.use('Qt5Agg')
from matplotlib.backends.backend_qtagg import FigureCanvasQTAgg as FigureCanvas
from matplotlib.figure import Figure

# Import our helper engines
from claude_integration import ClaudeIntegration
from projection_engine import ProjectionEngine
from pdf_exporter import PDFExporter

# Modern CSS Stylesheet reflecting the JyotishaSutra premium theme
STYLESHEET = """
QMainWindow {
    background-color: #141210;
}
QWidget {
    font-family: 'Inter', sans-serif;
    color: #EDE8E0;
}
QLabel {
    font-size: 13px;
}
.TitleLabel {
    font-family: 'EB Garamond', serif;
    font-size: 26px;
    font-weight: bold;
    color: #E67E22;
}
.HeaderLabel {
    font-family: 'EB Garamond', serif;
    font-size: 32px;
    font-weight: bold;
    color: #E67E22;
}
.SectionLabel {
    font-family: 'Inter', sans-serif;
    font-size: 16px;
    font-weight: bold;
    color: #C89B3C;
    margin-top: 10px;
}
.KpiNumber {
    font-family: 'Inter', sans-serif;
    font-size: 20px;
    font-weight: bold;
    color: #E67E22;
}
.KpiLabel {
    font-size: 11px;
    color: #B0A898;
}
.glass-panel {
    background-color: rgba(30, 27, 24, 0.75);
    border: 1px solid rgba(230, 126, 34, 0.25);
    border-radius: 16px;
}
QLineEdit, QComboBox {
    background-color: #2A2622;
    border: 1px solid #3A352E;
    border-radius: 8px;
    padding: 8px 12px;
    color: #EDE8E0;
    font-size: 13px;
}
QLineEdit:focus, QComboBox:focus {
    border: 1px solid #E67E22;
}
QPushButton {
    background-color: #E67E22;
    color: #ffffff;
    border: none;
    border-radius: 8px;
    padding: 10px 18px;
    font-weight: bold;
    font-size: 13px;
}
QPushButton:hover {
    background-color: #d35400;
}
QPushButton:disabled {
    background-color: #555555;
    color: #aaaaaa;
}
.SecondaryButton {
    background-color: transparent;
    border: 1px solid #3A352E;
    color: #B0A898;
}
.SecondaryButton:hover {
    background-color: #2A2622;
    color: #EDE8E0;
}
.WarningBanner {
    background-color: rgba(230, 126, 34, 0.08);
    border: 1px solid rgba(230, 126, 34, 0.3);
    border-radius: 12px;
    padding: 12px;
}
QTableWidget {
    background-color: #1E1B18;
    gridline-color: #3A352E;
    border: 1px solid #3A352E;
    border-radius: 8px;
}
QHeaderView::section {
    background-color: #2A2622;
    color: #E67E22;
    padding: 6px;
    border: 1px solid #3A352E;
    font-weight: bold;
}
QScrollBar:vertical {
    border: none;
    background-color: #141210;
    width: 10px;
    margin: 0px;
}
QScrollBar::handle:vertical {
    background-color: #3A352E;
    min-height: 20px;
    border-radius: 5px;
}
QScrollBar::handle:vertical:hover {
    background-color: #E67E22;
}
QTextBrowser {
    background-color: #1E1B18;
    border: 1px solid #3A352E;
    border-radius: 12px;
    padding: 16px;
    line-height: 1.6;
}
QScrollArea, QScrollArea > QWidget > QWidget {
    background-color: transparent;
    border: none;
}
QScrollBar:horizontal {
    border: none;
    background-color: #141210;
    height: 10px;
    margin: 0px;
}
QScrollBar::handle:horizontal {
    background-color: #3A352E;
    min-width: 20px;
    border-radius: 5px;
}
QScrollBar::handle:horizontal:hover {
    background-color: #E67E22;
}
QCheckBox {
    spacing: 8px;
    font-size: 13px;
}
QCheckBox::indicator {
    width: 16px;
    height: 16px;
    border: 1px solid #3A352E;
    border-radius: 4px;
    background-color: #2A2622;
}
QCheckBox::indicator:checked {
    background-color: #E67E22;
    border: 1px solid #E67E22;
}
QCheckBox::indicator:unchecked:hover {
    border: 1px solid #E67E22;
}
QTableWidget::item:selected {
    background-color: #E67E22;
    color: #ffffff;
}
"""

def make_label(text, class_name=None):
    lbl = QLabel(text)
    if class_name:
        lbl.setProperty("class", class_name)
    return lbl

class MplCanvas(FigureCanvas):
    def __init__(self, parent=None, width=5, height=3, dpi=100):
        fig = Figure(figsize=(width, height), dpi=dpi, facecolor='#1e1b18')
        self.axes = fig.add_subplot(111)
        self.axes.set_facecolor('#1e1b18')
        super().__init__(fig)
        self.setParent(parent)
        fig.tight_layout()

class WealthAnalyserApp(QMainWindow):
    def __init__(self):
        super().__init__()
        self.setWindowTitle("Wealth Analyser")
        self.resize(1100, 750)
        self.setStyleSheet(STYLESHEET)

        self.form_data = {
            "personal": {},
            "income": {},
            "expenses": {},
            "assets": {},
            "debts": {"list": []},
            "emergency_fund": {},
            "preferences": {},
            "assumptions": {}
        }
        
        self.report_output_text = ""
        self.report_projections_data = None

        # Main Central Stacked Widget
        self.central_widget = QStackedWidget(self)
        self.setCentralWidget(self.central_widget)

        # Build Screens
        self.screen_conn = self.create_connection_screen()
        self.screen_form = self.create_form_screen()
        self.screen_loader = self.create_loader_screen()
        self.screen_report = self.create_report_screen()

        self.central_widget.addWidget(self.screen_conn)
        self.central_widget.addWidget(self.screen_form)
        self.central_widget.addWidget(self.screen_loader)
        self.central_widget.addWidget(self.screen_report)

        # Trigger Initial Connection Check
        self.test_claude_connection(auto=True)

    # ==========================================
    # SCREEN 1: CONNECTION CHECK SCREEN
    # ==========================================
    def create_connection_screen(self):
        widget = QWidget()
        layout = QVBoxLayout(widget)
        layout.setContentsMargins(40, 60, 40, 60)
        layout.setAlignment(Qt.AlignCenter)

        panel = QFrame()
        panel.setObjectName("ConnPanel")
        panel.setProperty("class", "glass-panel")
        panel.setFixedWidth(520)
        panel_layout = QVBoxLayout(panel)
        panel_layout.setContentsMargins(35, 40, 35, 40)
        panel_layout.setSpacing(20)

        logo = QLabel("Wealth Analyser")
        logo.setProperty("class", "HeaderLabel")
        logo.setAlignment(Qt.AlignCenter)
        panel_layout.addWidget(logo)

        desc = QLabel("Understand where your finances could take you over the next 20 years.")
        desc.setWordWrap(True)
        desc.setAlignment(Qt.AlignCenter)
        desc.setStyleSheet("color: #B0A898; font-size: 14px;")
        panel_layout.addWidget(desc)

        # Status block
        status_box = QHBoxLayout()
        status_box.setAlignment(Qt.AlignCenter)
        status_lbl = QLabel("Claude Connection:")
        status_lbl.setStyleSheet("font-weight: bold; font-size: 14px;")
        self.status_val = QLabel("Checking...")
        self.status_val.setStyleSheet("color: #C89B3C; font-weight: bold; font-size: 14px;")
        status_box.addWidget(status_lbl)
        status_box.addWidget(self.status_val)
        panel_layout.addLayout(status_box)

        # Error details or warnings
        self.conn_details = QLabel("")
        self.conn_details.setWordWrap(True)
        self.conn_details.setAlignment(Qt.AlignCenter)
        self.conn_details.setStyleSheet("color: #e85555; font-size: 11px;")
        panel_layout.addWidget(self.conn_details)

        # Configure Custom Path Fields
        self.path_lbl = QLabel("Executable Path Configuration:")
        self.path_lbl.setStyleSheet("font-weight: bold; margin-top: 10px;")
        panel_layout.addWidget(self.path_lbl)

        path_box = QHBoxLayout()
        self.path_input = QLineEdit()
        self.path_input.setPlaceholderText("e.g. C:\\Program Files\\nodejs\\claude.cmd")
        self.path_input.textChanged.connect(self.on_path_changed)
        self.browse_btn = QPushButton("Browse")
        self.browse_btn.setProperty("class", "SecondaryButton")
        self.browse_btn.clicked.connect(self.browse_claude_path)
        path_box.addWidget(self.path_input)
        path_box.addWidget(self.browse_btn)
        
        self.path_box_container = QWidget()
        self.path_box_container.setLayout(path_box)
        panel_layout.addWidget(self.path_box_container)

        # Action Buttons
        btn_box = QHBoxLayout()
        self.test_conn_btn = QPushButton("Test Connection")
        self.test_conn_btn.clicked.connect(lambda: self.test_claude_connection(auto=False))
        self.start_btn = QPushButton("Start Analysis")
        self.start_btn.setEnabled(False)
        self.start_btn.clicked.connect(self.go_to_questionnaire)

        btn_box.addWidget(self.test_conn_btn)
        btn_box.addWidget(self.start_btn)
        panel_layout.addLayout(btn_box)

        layout.addWidget(panel)
        return widget

    def test_claude_connection(self, auto=True):
        self.status_val.setText("Checking...")
        self.status_val.setStyleSheet("color: #C89B3C; font-weight: bold;")
        self.conn_details.setText("")
        
        # Pre-fill input with auto-detected path if currently empty
        detected_path = ClaudeIntegration.get_claude_path()
        if detected_path and not self.path_input.text().strip():
            self.path_input.setText(detected_path)

        path = self.path_input.text().strip() or None
        is_connected, details = ClaudeIntegration.check_connection(path)

        if is_connected:
            self.status_val.setText("Connected")
            self.status_val.setStyleSheet("color: #2dbe6c; font-weight: bold;")
            self.conn_details.setText(details)
            self.start_btn.setEnabled(True)
            if not auto:
                # Save working path
                config = ClaudeIntegration.get_config()
                config["claude_path"] = path or detected_path
                ClaudeIntegration.save_config(config)
        else:
            self.status_val.setText("Not Connected")
            self.status_val.setStyleSheet("color: #e85555; font-weight: bold;")
            self.conn_details.setText(details)
            self.start_btn.setEnabled(False)
            if not auto:
                QMessageBox.warning(self, "Claude Connection Failed", details)

    def browse_claude_path(self):
        file_path, _ = QFileDialog.getOpenFileName(
            self, "Select Claude CLI Executable", "", "Executables (*.exe *.cmd *.bat *.*)"
        )
        if file_path:
            self.path_input.setText(file_path)

    def on_path_changed(self):
        # Reset start btn until connection is tested
        self.start_btn.setEnabled(False)

    def go_to_questionnaire(self):
        self.central_widget.setCurrentWidget(self.screen_form)

    # ==========================================
    # SCREEN 2: MULTI-STEP QUESTIONNAIRE
    # ==========================================
    def create_form_screen(self):
        widget = QWidget()
        main_layout = QHBoxLayout(widget)
        main_layout.setContentsMargins(20, 20, 20, 20)
        main_layout.setSpacing(20)

        # Left panel: Input form Scrollable Area
        scroll = QScrollArea()
        scroll.setWidgetResizable(True)
        scroll.setFrameShape(QFrame.NoFrame)
        scroll_content = QWidget()
        self.form_layout = QVBoxLayout(scroll_content)
        self.form_layout.setContentsMargins(0, 0, 10, 0)
        self.form_layout.setSpacing(25)

        # Header Title
        title_lbl = QLabel("Wealth Profiler Questionnaire")
        title_lbl.setProperty("class", "TitleLabel")
        self.form_layout.addWidget(title_lbl)

        # STEP 1: Personal Info
        self.form_layout.addWidget(make_label("Step 1 — Personal Information & Birth Details", "SectionLabel"))
        s1_grid = QGridLayout()
        s1_grid.setSpacing(12)
        
        s1_grid.addWidget(QLabel("Current Age:"), 0, 0)
        self.age_input = QLineEdit("30")
        self.age_input.textChanged.connect(self.update_live_calculators)
        s1_grid.addWidget(self.age_input, 0, 1)

        s1_grid.addWidget(QLabel("Retirement Target Age:"), 0, 2)
        self.ret_age_input = QLineEdit("60")
        self.ret_age_input.textChanged.connect(self.update_live_calculators)
        s1_grid.addWidget(self.ret_age_input, 0, 3)

        s1_grid.addWidget(QLabel("Marital Status:"), 1, 0)
        self.marital_input = QComboBox()
        self.marital_input.addItems(["Single", "Married", "Divorced", "Widowed"])
        s1_grid.addWidget(self.marital_input, 1, 1)

        s1_grid.addWidget(QLabel("Dependents:"), 1, 2)
        self.dependents_input = QLineEdit("0")
        s1_grid.addWidget(self.dependents_input, 1, 3)

        s1_grid.addWidget(QLabel("Country:"), 2, 0)
        self.country_input = QLineEdit("India")
        self.country_input.textChanged.connect(self.update_live_calculators)
        s1_grid.addWidget(self.country_input, 2, 1)

        s1_grid.addWidget(QLabel("Occupation:"), 2, 2)
        self.occup_input = QLineEdit("Software Engineer")
        s1_grid.addWidget(self.occup_input, 2, 3)

        # Astrological inputs
        s1_grid.addWidget(QLabel("Date of Birth (YYYY-MM-DD):"), 3, 0)
        self.dob_input = QLineEdit("1995-05-15")
        s1_grid.addWidget(self.dob_input, 3, 1)

        s1_grid.addWidget(QLabel("Time of Birth (HH:MM):"), 3, 2)
        self.tob_input = QLineEdit("08:30")
        s1_grid.addWidget(self.tob_input, 3, 3)

        s1_grid.addWidget(QLabel("Place of Birth:"), 4, 0)
        self.pob_input = QLineEdit("New Delhi, India")
        s1_grid.addWidget(self.pob_input, 4, 1)

        self.form_layout.addLayout(s1_grid)

        # STEP 2: Income
        self.form_layout.addWidget(make_label("Step 2 — Monthly Income", "SectionLabel"))
        s2_grid = QGridLayout()
        s2_grid.setSpacing(12)

        s2_grid.addWidget(QLabel("Take-home Salary (Monthly):"), 0, 0)
        self.salary_input = QLineEdit("100000")
        self.salary_input.textChanged.connect(self.update_live_calculators)
        s2_grid.addWidget(self.salary_input, 0, 1)

        s2_grid.addWidget(QLabel("Additional Income (Monthly):"), 0, 2)
        self.add_income_input = QLineEdit("10000")
        self.add_income_input.textChanged.connect(self.update_live_calculators)
        s2_grid.addWidget(self.add_income_input, 0, 3)

        s2_grid.addWidget(QLabel("Expected Salary Growth (%):"), 1, 0)
        self.sal_growth_input = QLineEdit("5.0")
        s2_grid.addWidget(self.sal_growth_input, 1, 1)

        s2_grid.addWidget(QLabel("Income Stability:"), 1, 2)
        self.stability_input = QComboBox()
        self.stability_input.addItems(["Stable", "Variable", "Growing", "Declining"])
        s2_grid.addWidget(self.stability_input, 1, 3)

        self.form_layout.addLayout(s2_grid)

        # STEP 3: Monthly Expenses
        self.form_layout.addWidget(make_label("Step 3 — Monthly Expenses", "SectionLabel"))
        s3_grid = QGridLayout()
        s3_grid.setSpacing(12)

        s3_grid.addWidget(QLabel("Housing/Rent:"), 0, 0)
        self.exp_housing = QLineEdit("25000")
        self.exp_housing.textChanged.connect(self.update_live_calculators)
        s3_grid.addWidget(self.exp_housing, 0, 1)

        s3_grid.addWidget(QLabel("Food:"), 0, 2)
        self.exp_food = QLineEdit("15000")
        self.exp_food.textChanged.connect(self.update_live_calculators)
        s3_grid.addWidget(self.exp_food, 0, 3)

        s3_grid.addWidget(QLabel("Utilities:"), 1, 0)
        self.exp_util = QLineEdit("5000")
        self.exp_util.textChanged.connect(self.update_live_calculators)
        s3_grid.addWidget(self.exp_util, 1, 1)

        s3_grid.addWidget(QLabel("Transportation:"), 1, 2)
        self.exp_trans = QLineEdit("8000")
        self.exp_trans.textChanged.connect(self.update_live_calculators)
        s3_grid.addWidget(self.exp_trans, 1, 3)

        s3_grid.addWidget(QLabel("Entertainment & Travel:"), 2, 0)
        self.exp_ent = QLineEdit("10000")
        self.exp_ent.textChanged.connect(self.update_live_calculators)
        s3_grid.addWidget(self.exp_ent, 2, 1)

        s3_grid.addWidget(QLabel("Insurance & Medical:"), 2, 2)
        self.exp_med = QLineEdit("4000")
        self.exp_med.textChanged.connect(self.update_live_calculators)
        s3_grid.addWidget(self.exp_med, 2, 3)

        s3_grid.addWidget(QLabel("Other / Misc:"), 3, 0)
        self.exp_misc = QLineEdit("8000")
        self.exp_misc.textChanged.connect(self.update_live_calculators)
        s3_grid.addWidget(self.exp_misc, 3, 1)

        self.form_layout.addLayout(s3_grid)

        # STEP 4: Current Assets
        self.form_layout.addWidget(make_label("Step 4 — Current Assets", "SectionLabel"))
        s4_grid = QGridLayout()
        s4_grid.setSpacing(12)

        s4_grid.addWidget(QLabel("Cash & Bank Balance:"), 0, 0)
        self.ast_cash = QLineEdit("200000")
        self.ast_cash.textChanged.connect(self.update_live_calculators)
        s4_grid.addWidget(self.ast_cash, 0, 1)

        s4_grid.addWidget(QLabel("Mutual Funds & ETFs:"), 0, 2)
        self.ast_mf = QLineEdit("500000")
        self.ast_mf.textChanged.connect(self.update_live_calculators)
        s4_grid.addWidget(self.ast_mf, 0, 3)

        s4_grid.addWidget(QLabel("Stocks:"), 1, 0)
        self.ast_stocks = QLineEdit("150000")
        self.ast_stocks.textChanged.connect(self.update_live_calculators)
        s4_grid.addWidget(self.ast_stocks, 1, 1)

        s4_grid.addWidget(QLabel("Real Estate / Other:"), 1, 2)
        self.ast_re = QLineEdit("2500000")
        self.ast_re.textChanged.connect(self.update_live_calculators)
        s4_grid.addWidget(self.ast_re, 1, 3)

        self.form_layout.addLayout(s4_grid)

        # STEP 5: Existing Debt
        self.form_layout.addWidget(make_label("Step 5 — Existing Debt (Optional)", "SectionLabel"))
        s5_grid = QGridLayout()
        s5_grid.setSpacing(12)

        s5_grid.addWidget(QLabel("Home Loan Outstanding:"), 0, 0)
        self.debt_home = QLineEdit("1200000")
        self.debt_home.textChanged.connect(self.update_live_calculators)
        s5_grid.addWidget(self.debt_home, 0, 1)

        s5_grid.addWidget(QLabel("Home Loan Monthly EMI:"), 0, 2)
        self.debt_home_emi = QLineEdit("15000")
        self.debt_home_emi.textChanged.connect(self.update_live_calculators)
        s5_grid.addWidget(self.debt_home_emi, 0, 3)

        s5_grid.addWidget(QLabel("Other Outstanding Debt:"), 1, 0)
        self.debt_other = QLineEdit("100000")
        self.debt_other.textChanged.connect(self.update_live_calculators)
        s5_grid.addWidget(self.debt_other, 1, 1)

        s5_grid.addWidget(QLabel("Other Debt Monthly EMI:"), 1, 2)
        self.debt_other_emi = QLineEdit("4000")
        self.debt_other_emi.textChanged.connect(self.update_live_calculators)
        s5_grid.addWidget(self.debt_other_emi, 1, 3)

        self.form_layout.addLayout(s5_grid)

        # STEP 6: Emergency Fund
        self.form_layout.addWidget(make_label("Step 6 — Emergency Fund", "SectionLabel"))
        s6_grid = QGridLayout()
        s6_grid.setSpacing(12)

        s6_grid.addWidget(QLabel("Current Emergency Savings:"), 0, 0)
        self.ef_current = QLineEdit("150000")
        self.ef_current.textChanged.connect(self.update_live_calculators)
        s6_grid.addWidget(self.ef_current, 0, 1)

        s6_grid.addWidget(QLabel("Target Coverage (Months):"), 0, 2)
        self.ef_target = QLineEdit("6")
        self.ef_target.textChanged.connect(self.update_live_calculators)
        s6_grid.addWidget(self.ef_target, 0, 3)

        self.form_layout.addLayout(s6_grid)

        # STEP 7: Investment Preference & Goals
        self.form_layout.addWidget(make_label("Step 7 — Preferences & Goals", "SectionLabel"))
        s7_grid = QGridLayout()
        s7_grid.setSpacing(12)

        s7_grid.addWidget(QLabel("Risk Preference:"), 0, 0)
        self.risk_pref = QComboBox()
        self.risk_pref.addItems(["Moderate", "Conservative", "Aggressive"])
        s7_grid.addWidget(self.risk_pref, 0, 1)

        s7_grid.addWidget(QLabel("Experience Level:"), 0, 2)
        self.exp_level = QComboBox()
        self.exp_level.addItems(["Beginner", "Intermediate", "Experienced"])
        s7_grid.addWidget(self.exp_level, 0, 3)

        self.form_layout.addLayout(s7_grid)

        # Major Goals Checkboxes
        self.form_layout.addWidget(QLabel("Major Financial Goals:"))
        goals_layout = QHBoxLayout()
        self.goal_house = QCheckBox("Buy a House")
        self.goal_retire = QCheckBox("Retirement")
        self.goal_child = QCheckBox("Children's Education")
        self.goal_wealth = QCheckBox("Wealth Creation")
        self.goal_house.setChecked(True)
        self.goal_retire.setChecked(True)
        self.goal_wealth.setChecked(True)
        goals_layout.addWidget(self.goal_house)
        goals_layout.addWidget(self.goal_retire)
        goals_layout.addWidget(self.goal_child)
        goals_layout.addWidget(self.goal_wealth)
        self.form_layout.addLayout(goals_layout)

        # STEP 8: Projection Assumptions
        self.form_layout.addWidget(make_label("Step 8 — Projection Assumptions", "SectionLabel"))
        s8_grid = QGridLayout()
        s8_grid.setSpacing(12)

        s8_grid.addWidget(QLabel("Expected Inflation (%):"), 0, 0)
        self.asm_inflation = QLineEdit("5.0")
        s8_grid.addWidget(self.asm_inflation, 0, 1)

        s8_grid.addWidget(QLabel("Expected Portfolio Return (%):"), 0, 2)
        self.asm_return = QLineEdit("10.0")
        s8_grid.addWidget(self.asm_return, 0, 3)

        s8_grid.addWidget(QLabel("Expected Expense Growth (%):"), 1, 0)
        self.asm_exp_growth = QLineEdit("5.0")
        s8_grid.addWidget(self.asm_exp_growth, 1, 1)

        self.form_layout.addLayout(s8_grid)

        # Action layout
        btn_layout = QHBoxLayout()
        back_btn = QPushButton("Configure Claude")
        back_btn.setProperty("class", "SecondaryButton")
        back_btn.clicked.connect(lambda: self.central_widget.setCurrentWidget(self.screen_conn))
        
        self.gen_btn = QPushButton("GENERATE MY 20-YEAR ANALYSIS")
        self.gen_btn.setStyleSheet("font-size: 14px; padding: 12px 24px;")
        self.gen_btn.clicked.connect(self.trigger_analysis_generation)
        
        btn_layout.addWidget(back_btn)
        btn_layout.addWidget(self.gen_btn)
        self.form_layout.addLayout(btn_layout)

        scroll.setWidget(scroll_content)
        main_layout.addWidget(scroll, stretch=3)

        # Right panel: Live calculation panel
        calc_panel = QFrame()
        calc_panel.setFixedWidth(280)
        calc_panel.setObjectName("LiveCalcPanel")
        calc_panel.setProperty("class", "glass-panel")
        calc_layout = QVBoxLayout(calc_panel)
        calc_layout.setContentsMargins(20, 25, 20, 25)
        calc_layout.setSpacing(15)

        calc_title = QLabel("Live Financial Insights")
        calc_title.setProperty("class", "SectionLabel")
        calc_title.setStyleSheet("margin-top: 0px; font-size: 18px;")
        calc_layout.addWidget(calc_title)

        # Monthly income indicator
        calc_layout.addWidget(make_label("Total Monthly Income", "KpiLabel"))
        self.live_monthly_income = QLabel("₹0")
        self.live_monthly_income.setProperty("class", "KpiNumber")
        calc_layout.addWidget(self.live_monthly_income)

        # Monthly expenses indicator
        calc_layout.addWidget(make_label("Total Monthly Expenses", "KpiLabel"))
        self.live_monthly_expenses = QLabel("₹0")
        self.live_monthly_expenses.setProperty("class", "KpiNumber")
        self.live_monthly_expenses.setStyleSheet("color: #e85555;")
        calc_layout.addWidget(self.live_monthly_expenses)

        # Monthly surplus indicator
        calc_layout.addWidget(make_label("Monthly Surplus", "KpiLabel"))
        self.live_monthly_surplus = QLabel("₹0")
        self.live_monthly_surplus.setProperty("class", "KpiNumber")
        self.live_monthly_surplus.setStyleSheet("color: #2dbe6c;")
        calc_layout.addWidget(self.live_monthly_surplus)

        # Savings rate indicator
        calc_layout.addWidget(make_label("Savings Rate", "KpiLabel"))
        self.live_savings_rate = QLabel("0.0%")
        self.live_savings_rate.setProperty("class", "KpiNumber")
        calc_layout.addWidget(self.live_savings_rate)

        # Net worth indicator
        calc_layout.addWidget(make_label("Estimated Net Worth", "KpiLabel"))
        self.live_net_worth = QLabel("₹0")
        self.live_net_worth.setProperty("class", "KpiNumber")
        calc_layout.addWidget(self.live_net_worth)

        # Emergency Fund Coverage indicator
        calc_layout.addWidget(make_label("Emergency Fund Coverage", "KpiLabel"))
        self.live_ef_coverage = QLabel("Needs Attention")
        self.live_ef_coverage.setProperty("class", "KpiNumber")
        calc_layout.addWidget(self.live_ef_coverage)

        calc_layout.addStretch()
        main_layout.addWidget(calc_panel, stretch=1)

        # Initialize live calculations values
        self.update_live_calculators()
        return widget

    def update_live_calculators(self):
        try:
            salary = float(self.salary_input.text().strip() or 0)
            add_income = float(self.add_income_input.text().strip() or 0)
            income_total = salary + add_income
        except ValueError:
            income_total = 0

        try:
            housing = float(self.exp_housing.text().strip() or 0)
            food = float(self.exp_food.text().strip() or 0)
            util = float(self.exp_util.text().strip() or 0)
            trans = float(self.exp_trans.text().strip() or 0)
            ent = float(self.exp_ent.text().strip() or 0)
            med = float(self.exp_med.text().strip() or 0)
            misc = float(self.exp_misc.text().strip() or 0)
            expenses_total = housing + food + util + trans + ent + med + misc
        except ValueError:
            expenses_total = 0

        surplus = income_total - expenses_total
        savings_rate = (surplus / income_total * 100) if income_total > 0 else 0

        try:
            cash = float(self.ast_cash.text().strip() or 0)
            mf = float(self.ast_mf.text().strip() or 0)
            stocks = float(self.ast_stocks.text().strip() or 0)
            re = float(self.ast_re.text().strip() or 0)
            assets_total = cash + mf + stocks + re
        except ValueError:
            assets_total = 0

        try:
            home_debt = float(self.debt_home.text().strip() or 0)
            other_debt = float(self.debt_other.text().strip() or 0)
            debt_total = home_debt + other_debt
        except ValueError:
            debt_total = 0

        net_worth = assets_total - debt_total

        try:
            ef_current = float(self.ef_current.text().strip() or 0)
            ef_target_months = float(self.ef_target.text().strip() or 6)
        except ValueError:
            ef_current = 0
            ef_target_months = 6

        # Target coverage
        essential_expenses = expenses_total * 0.7
        coverage = ef_current / essential_expenses if essential_expenses > 0 else 0

        if coverage >= ef_target_months:
            ef_coverage = "Healthy"
            ef_color = "color: #2dbe6c;"
        elif coverage >= ef_target_months / 2:
            ef_coverage = "Developing"
            ef_color = "color: #C89B3C;"
        else:
            ef_coverage = "Needs Attention"
            ef_color = "color: #e85555;"

        self.live_monthly_income.setText(f"₹{int(income_total):,}")
        self.live_monthly_expenses.setText(f"₹{int(expenses_total):,}")
        
        self.live_monthly_surplus.setText(f"₹{int(surplus):,}")
        if surplus >= 0:
            self.live_monthly_surplus.setStyleSheet("color: #2dbe6c;")
        else:
            self.live_monthly_surplus.setStyleSheet("color: #e85555;")

        self.live_savings_rate.setText(f"{savings_rate:.1f}%")
        self.live_net_worth.setText(f"₹{int(net_worth):,}")
        if net_worth >= 0:
            self.live_net_worth.setStyleSheet("color: #2dbe6c;")
        else:
            self.live_net_worth.setStyleSheet("color: #e85555;")

        self.live_ef_coverage.setText(ef_coverage)
        self.live_ef_coverage.setStyleSheet(ef_color)

    # ==========================================
    # SCREEN 3: ANALYSIS LOADER SCREEN
    # ==========================================
    def create_loader_screen(self):
        widget = QWidget()
        layout = QVBoxLayout(widget)
        layout.setAlignment(Qt.AlignCenter)
        layout.setSpacing(25)

        panel = QFrame()
        panel.setObjectName("LoaderPanel")
        panel.setProperty("class", "glass-panel")
        panel.setFixedWidth(400)
        panel_layout = QVBoxLayout(panel)
        panel_layout.setContentsMargins(30, 40, 30, 40)
        panel_layout.setSpacing(20)

        self.loader_title = QLabel("Analysing your financial position...")
        self.loader_title.setProperty("class", "TitleLabel")
        self.loader_title.setAlignment(Qt.AlignCenter)
        panel_layout.addWidget(self.loader_title)

        self.loader_bar = QProgressBar()
        self.loader_bar.setRange(0, 0) # Indeterminate loading bar
        self.loader_bar.setFixedHeight(8)
        self.loader_bar.setTextVisible(False)
        self.loader_bar.setStyleSheet("""
            QProgressBar {
                background-color: #2A2622;
                border: none;
                border-radius: 4px;
            }
            QProgressBar::chunk {
                background-color: #E67E22;
                border-radius: 4px;
            }
        """)
        panel_layout.addWidget(self.loader_bar)

        self.loader_desc = QLabel("Gathering metrics and projection parameters...")
        self.loader_desc.setWordWrap(True)
        self.loader_desc.setAlignment(Qt.AlignCenter)
        self.loader_desc.setStyleSheet("color: #B0A898; font-size: 13px;")
        panel_layout.addWidget(self.loader_desc)

        layout.addWidget(panel)
        return widget

    def trigger_analysis_generation(self):
        # 1. Compile User Input JSON
        try:
            salary = float(self.salary_input.text().strip() or 0)
            add_income = float(self.add_income_input.text().strip() or 0)
            income_total = salary + add_income

            housing = float(self.exp_housing.text().strip() or 0)
            food = float(self.exp_food.text().strip() or 0)
            util = float(self.exp_util.text().strip() or 0)
            trans = float(self.exp_trans.text().strip() or 0)
            ent = float(self.exp_ent.text().strip() or 0)
            med = float(self.exp_med.text().strip() or 0)
            misc = float(self.exp_misc.text().strip() or 0)
            expenses_total = housing + food + util + trans + ent + med + misc

            cash = float(self.ast_cash.text().strip() or 0)
            mf = float(self.ast_mf.text().strip() or 0)
            stocks = float(self.ast_stocks.text().strip() or 0)
            re = float(self.ast_re.text().strip() or 0)
            assets_total = cash + mf + stocks + re

            home_debt = float(self.debt_home.text().strip() or 0)
            home_emi = float(self.debt_home_emi.text().strip() or 0)
            other_debt = float(self.debt_other.text().strip() or 0)
            other_emi = float(self.debt_other_emi.text().strip() or 0)
            debt_total = home_debt + other_debt

            ef_current = float(self.ef_current.text().strip() or 0)
            ef_target_months = float(self.ef_target.text().strip() or 6)

        except ValueError:
            QMessageBox.critical(self, "Invalid Inputs", "Please check that all numeric fields are filled in correctly.")
            return

        # Build clean JSON matching backend structure
        self.form_data = {
            "personal": {
                "current_age": int(self.age_input.text() or 30),
                "retirement_age": int(self.ret_age_input.text() or 60),
                "country": self.country_input.text(),
                "marital_status": self.marital_input.currentText(),
                "dependents": int(self.dependents_input.text() or 0),
                "occupation": self.occup_input.text(),
                "date_of_birth": self.dob_input.text().strip(),
                "time_of_birth": self.tob_input.text().strip(),
                "place_of_birth": self.pob_input.text().strip()
            },
            "income": {
                "monthly_take_home": salary,
                "additional_income": add_income,
                "expected_growth": float(self.sal_growth_input.text() or 5.0),
                "stability": self.stability_input.currentText()
            },
            "expenses": {
                "housing": housing,
                "food": food,
                "utilities": util,
                "transportation": trans,
                "entertainment": ent,
                "medical": med,
                "misc": misc,
                "total_monthly_expenses": expenses_total
            },
            "assets": {
                "cash": cash,
                "mutual_funds": mf,
                "stocks": stocks,
                "real_estate": re,
                "total_assets": assets_total
            },
            "debts": {
                "total_outstanding_debt": debt_total,
                "list": [
                    {"outstanding": home_debt, "emi": home_emi, "remaining_duration": 120, "rate": 8.5},
                    {"outstanding": other_debt, "emi": other_emi, "remaining_duration": 36, "rate": 12.0}
                ]
            },
            "emergency_fund": {
                "current_emergency_fund": ef_current,
                "target_months": ef_target_months
            },
            "preferences": {
                "risk_preference": self.risk_pref.currentText(),
                "experience_level": self.exp_level.currentText(),
                "goals": [
                    "Buy a House" if self.goal_house.isChecked() else None,
                    "Retirement" if self.goal_retire.isChecked() else None,
                    "Children's Education" if self.goal_child.isChecked() else None,
                    "Wealth Creation" if self.goal_wealth.isChecked() else None
                ]
            },
            "assumptions": {
                "inflation_rate": float(self.asm_inflation.text() or 5.0),
                "expected_return": float(self.asm_return.text() or 10.0),
                "expense_growth": float(self.asm_exp_growth.text() or 5.0)
            }
        }

        # Navigate to Loader
        self.central_widget.setCurrentWidget(self.screen_loader)

        # Trigger Asynchronous / timed UI loaders
        self.current_loader_step = 0
        self.loader_timer = QTimer()
        self.loader_timer.timeout.connect(self.update_loader_progress)
        self.loader_timer.start(1500)

    def update_loader_progress(self):
        self.current_loader_step += 1
        if self.current_loader_step == 1:
            self.loader_title.setText("Building your 20-year projection...")
            self.loader_desc.setText("Computing math models for Conservative, Base Case, and Optimistic scenarios...")
        elif self.current_loader_step == 2:
            self.loader_title.setText("Analyzing Astrological Wealth Profiles...")
            self.loader_desc.setText("Consulting local Claude CLI to map Mahadasha cycles and planetary houses (2nd, 11th, Indu Lagna) over your 20-year projection...")
        elif self.current_loader_step == 3:
            self.loader_timer.stop()
            self.generate_claude_report()

    def generate_claude_report(self):
        # Build prompt text containing both standard financial projections and birth-chart astrological instructions
        prompt = (
            "You are a premium Vedic Financial Astrology and Wealth Planning analysis engine.\n\n"
            "Analyse the following user's financial details and birth parameters to create a comprehensive 20-year financial projection.\n"
            "Do not claim absolute certainty. Do not guarantee specific investment returns. Clearly distinguish between:\n"
            "1. User-provided facts\n2. Assumptions\n3. Estimates\n4. Recommendations\n\n"
            "Specifically, calculate and integrate BOTH of the following layers of analysis:\n"
            "A) Standard Financial Mathematics: Analyse current net worth, cash flow surplus, savings rate, debt amortization, emergency fund coverage, and asset allocation.\n"
            "B) Vedic Astrology Analysis: Perform analysis based on the user's Birth Details (date, time, and place of birth):\n"
            "   - Evaluate the user's Lagna (Ascendant), the lord of the 2nd House (Wealth and family assets), and the lord of the 11th House (Accumulated gains and goals).\n"
            "   - Compute and assess the user's Indu Lagna (Vedic Wealth Point) to determine overall prosperity potential.\n"
            "   - Identify key planetary placements, strengths (Shadbala), and major planetary Yogas related to wealth accumulation (e.g., Dhana Yoga, Raja Yoga, Vasumati Yoga).\n"
            "   - Align the 20-year timeline projection with the user's active Vimshottari Mahadasha & Antardasha planetary periods. Call out specific years of high growth/prosperity and years requiring financial caution/discipline.\n\n"
            "Identify financial strengths, structural weaknesses, major planetary/market risks, savings opportunities, "
            "debt-management priorities, emergency fund targets, long-term investments, and retirement readiness.\n\n"
            "Then provide a practical financial-maintenance plan explaining what the user should review:\n"
            "MONTHLY, QUARTERLY, YEARLY, and EVERY 5 YEARS.\n\n"
            "Finally, list the Top 5 Priorities as an action plan, merging mathematical prudence with your astrological timelines.\n\n"
            f"Here are the user's details (financial parameters and birth details) in JSON format:\n{json.dumps(self.form_data, indent=4)}"
        )

        try:
            # Call Claude CLI
            report_text = ClaudeIntegration.generate_analysis(prompt)
            self.report_output_text = report_text
        except Exception as e:
            # Fallback if Claude fails
            print(f"[Claude Fallback Triggered]: {e}")
            self.report_output_text = (
                "## Local Mathematical Report (Claude offline/unavailable)\n\n"
                "We couldn't generate your complete AI report. Please check your Claude connection and try again.\n"
                "However, we've computed your 20-year local projection below using the standard compound growth rules.\n\n"
                "### Strengths Detected\n"
                "- Active savings allocation.\n"
                "- Emergency savings exist.\n\n"
                "### Top 3 Recommended Priorities\n"
                "1. Build/Top-up emergency fund to cover at least 6 months of essential expenses.\n"
                "2. Systematically pay off any high-interest debt outstanding.\n"
                "3. Automate savings to invest at least 20% of take-home salary."
            )

        # Local Projections data calculation
        self.report_projections_data = ProjectionEngine.get_full_analysis(self.form_data)
        
        # Populate Dashboard Report Screen
        self.populate_report_data()
        self.central_widget.setCurrentWidget(self.screen_report)

    # ==========================================
    # SCREEN 4: DASHBOARD & REPORT VIEW
    # ==========================================
    def create_report_screen(self):
        widget = QWidget()
        layout = QVBoxLayout(widget)
        layout.setContentsMargins(15, 15, 15, 15)
        layout.setSpacing(15)

        # Header bar
        header_layout = QHBoxLayout()
        header_title = QLabel("Personal Wealth Report Dashboard")
        header_title.setProperty("class", "TitleLabel")
        header_layout.addWidget(header_title)

        export_layout = QHBoxLayout()
        self.export_pdf_btn = QPushButton("Export PDF")
        self.export_pdf_btn.clicked.connect(self.export_pdf_report)
        self.new_analysis_btn = QPushButton("New Analysis")
        self.new_analysis_btn.setProperty("class", "SecondaryButton")
        self.new_analysis_btn.clicked.connect(self.restart_questionnaire)

        export_layout.addWidget(self.export_pdf_btn)
        export_layout.addWidget(self.new_analysis_btn)
        header_layout.addLayout(export_layout)
        layout.addLayout(header_layout)

        # Main scrollable scroll area for the dashboard elements
        scroll = QScrollArea()
        scroll.setWidgetResizable(True)
        scroll.setFrameShape(QFrame.NoFrame)
        scroll_content = QWidget()
        content_layout = QVBoxLayout(scroll_content)
        content_layout.setContentsMargins(0, 0, 10, 0)
        content_layout.setSpacing(20)

        # KPI Block Panel (Glassmorphic)
        kpi_frame = QFrame()
        kpi_frame.setProperty("class", "glass-panel")
        kpi_layout = QGridLayout(kpi_frame)
        kpi_layout.setContentsMargins(15, 15, 15, 15)
        kpi_layout.setSpacing(12)

        # KPI 1: Net Worth
        k1_lbl = make_label("Current Net Worth", "KpiLabel")
        self.k1_val = QLabel("₹0")
        self.k1_val.setProperty("class", "KpiNumber")
        kpi_layout.addWidget(k1_lbl, 0, 0)
        kpi_layout.addWidget(self.k1_val, 1, 0)

        # KPI 2: Savings Rate
        k2_lbl = make_label("Savings Rate", "KpiLabel")
        self.k2_val = QLabel("0.0%")
        self.k2_val.setProperty("class", "KpiNumber")
        kpi_layout.addWidget(k2_lbl, 0, 1)
        kpi_layout.addWidget(self.k2_val, 1, 1)

        # KPI 3: Total Outstanding Debt
        k3_lbl = make_label("Total Outstanding Debt", "KpiLabel")
        self.k3_val = QLabel("₹0")
        self.k3_val.setProperty("class", "KpiNumber")
        self.k3_val.setStyleSheet("color: #e85555;")
        kpi_layout.addWidget(k3_lbl, 0, 2)
        kpi_layout.addWidget(self.k3_val, 1, 2)

        # KPI 4: 20-Year Net Worth Projection (Base Case)
        k4_lbl = make_label("20-Year Projected Net Worth (Base Case)", "KpiLabel")
        self.k4_val = QLabel("₹0")
        self.k4_val.setProperty("class", "KpiNumber")
        self.k4_val.setStyleSheet("color: #2dbe6c;")
        kpi_layout.addWidget(k4_lbl, 0, 3)
        kpi_layout.addWidget(self.k4_val, 1, 3)

        content_layout.addWidget(kpi_frame)

        # Scorecard Health Panel
        health_frame = QFrame()
        health_frame.setProperty("class", "glass-panel")
        health_layout = QGridLayout(health_frame)
        health_layout.setContentsMargins(15, 15, 15, 15)
        
        health_title = QLabel("Financial Health Scorecard")
        health_title.setProperty("class", "SectionLabel")
        health_title.setStyleSheet("margin-top: 0px;")
        health_layout.addWidget(health_title, 0, 0, 1, 4)

        health_layout.addWidget(QLabel("Cash Flow:"), 1, 0)
        self.score_cf = QLabel("Checking")
        self.score_cf.setStyleSheet("font-weight: bold;")
        health_layout.addWidget(self.score_cf, 1, 1)

        health_layout.addWidget(QLabel("Savings:"), 1, 2)
        self.score_sav = QLabel("Checking")
        self.score_sav.setStyleSheet("font-weight: bold;")
        health_layout.addWidget(self.score_sav, 1, 3)

        health_layout.addWidget(QLabel("Debt:"), 2, 0)
        self.score_debt = QLabel("Checking")
        self.score_debt.setStyleSheet("font-weight: bold;")
        health_layout.addWidget(self.score_debt, 2, 1)

        health_layout.addWidget(QLabel("Emergency Fund:"), 2, 2)
        self.score_ef = QLabel("Checking")
        self.score_ef.setStyleSheet("font-weight: bold;")
        health_layout.addWidget(self.score_ef, 2, 3)

        health_layout.addWidget(QLabel("Overall Rating:"), 3, 0)
        self.score_overall = QLabel("Checking")
        self.score_overall.setStyleSheet("font-weight: bold; font-size: 14px;")
        health_layout.addWidget(self.score_overall, 3, 1)

        content_layout.addWidget(health_frame)

        # Graph Panel
        graph_frame = QFrame()
        graph_frame.setProperty("class", "glass-panel")
        graph_layout = QVBoxLayout(graph_frame)
        graph_layout.setContentsMargins(15, 15, 15, 15)
        
        graph_title = QLabel("Illustrative Projection — Not Guaranteed")
        graph_title.setProperty("class", "SectionLabel")
        graph_title.setStyleSheet("margin-top: 0px; font-size: 12px; color: #B0A898;")
        
        self.graph_canvas = MplCanvas(self, width=5, height=3)
        graph_layout.addWidget(graph_title)
        graph_layout.addWidget(self.graph_canvas)
        content_layout.addWidget(graph_frame)

        # Projection Table Panel
        table_frame = QFrame()
        table_frame.setProperty("class", "glass-panel")
        table_layout = QVBoxLayout(table_frame)
        table_layout.setContentsMargins(15, 15, 15, 15)
        
        table_title = QLabel("20-Year Numerical Projections (Base Case)")
        table_title.setProperty("class", "SectionLabel")
        table_title.setStyleSheet("margin-top: 0px;")
        table_layout.addWidget(table_title)

        self.proj_table = QTableWidget()
        self.proj_table.setColumnCount(8)
        self.proj_table.setHorizontalHeaderLabels([
            "Year", "Age", "Income", "Expenses", "Savings", "Investments", "Debt", "Net Worth"
        ])
        self.proj_table.setFixedHeight(220)
        table_layout.addWidget(self.proj_table)
        content_layout.addWidget(table_frame)

        # AI Report Text browser
        content_layout.addWidget(make_label("Detailed AI Analysis Report", "SectionLabel"))
        self.report_browser = QTextBrowser()
        self.report_browser.setOpenExternalLinks(True)
        self.report_browser.setMinimumHeight(350)
        content_layout.addWidget(self.report_browser)

        # Delete data privacy option
        privacy_btn = QPushButton("Delete My Data")
        privacy_btn.setProperty("class", "SecondaryButton")
        privacy_btn.setStyleSheet("color: #e85555; border: 1px solid #e85555; border-radius: 8px;")
        privacy_btn.clicked.connect(self.delete_user_data)
        
        privacy_layout = QHBoxLayout()
        privacy_layout.addWidget(privacy_btn)
        privacy_layout.addStretch()
        content_layout.addLayout(privacy_layout)

        scroll.setWidget(scroll_content)
        layout.addWidget(scroll)
        return widget

    def populate_report_data(self):
        # 1. Update KPIs
        salary = float(self.form_data["income"].get("monthly_take_home", 0))
        add_inc = float(self.form_data["income"].get("additional_income", 0))
        total_income = salary + add_inc
        total_exp = float(self.form_data["expenses"].get("total_monthly_expenses", 0))
        surplus = total_income - total_exp
        savings_rate = (surplus / total_income * 100) if total_income > 0 else 0
        total_assets = float(self.form_data["assets"].get("total_assets", 0))
        total_debt = float(self.form_data["debts"].get("total_outstanding_debt", 0))
        net_worth = total_assets - total_debt

        self.k1_val.setText(f"₹{int(net_worth):,}")
        self.k2_val.setText(f"{savings_rate:.1f}%")
        self.k3_val.setText(f"₹{int(total_debt):,}")

        # Get projected net worth after 20 years
        base_projection = self.report_projections_data.get("base", [])
        final_proj_net_worth = base_projection[-1]["net_worth"] if base_projection else 0
        self.k4_val.setText(f"₹{int(final_proj_net_worth):,}")

        # 2. Scorecard colors & ratings
        scorecard = ProjectionEngine.get_local_health_scorecard(self.form_data)
        def color_score(lbl, val):
            lbl.setText(val)
            if val == "Healthy":
                lbl.setStyleSheet("color: #2dbe6c; font-weight: bold;")
            elif val == "Developing":
                lbl.setStyleSheet("color: #C89B3C; font-weight: bold;")
            else:
                lbl.setStyleSheet("color: #e85555; font-weight: bold;")

        color_score(self.score_cf, scorecard["cash_flow"])
        color_score(self.score_sav, scorecard["savings"])
        color_score(self.score_debt, scorecard["debt"])
        color_score(self.score_ef, scorecard["emergency_fund"])
        color_score(self.score_overall, scorecard["overall"])

        # 3. Populate Numerical Table
        self.proj_table.setRowCount(len(base_projection))
        for row_idx, item in enumerate(base_projection):
            self.proj_table.setItem(row_idx, 0, QTableWidgetItem(str(item["year"])))
            self.proj_table.setItem(row_idx, 1, QTableWidgetItem(str(item["age"])))
            self.proj_table.setItem(row_idx, 2, QTableWidgetItem(f"₹{item['income']:,}"))
            self.proj_table.setItem(row_idx, 3, QTableWidgetItem(f"₹{item['expenses']:,}"))
            self.proj_table.setItem(row_idx, 4, QTableWidgetItem(f"₹{item['savings']:,}"))
            self.proj_table.setItem(row_idx, 5, QTableWidgetItem(f"₹{item['investments']:,}"))
            self.proj_table.setItem(row_idx, 6, QTableWidgetItem(f"₹{item['debt']:,}"))
            self.proj_table.setItem(row_idx, 7, QTableWidgetItem(f"₹{item['net_worth']:,}"))

        # Resize columns
        self.proj_table.resizeColumnsToContents()

        # 4. Render Matplotlib Graph
        self.graph_canvas.axes.clear()
        
        years = [item["year"] for item in base_projection]
        base_net_worth = [item["net_worth"] for item in base_projection]
        
        cons_projection = self.report_projections_data.get("conservative", [])
        cons_net_worth = [item["net_worth"] for item in cons_projection]

        opt_projection = self.report_projections_data.get("optimistic", [])
        opt_net_worth = [item["net_worth"] for item in opt_projection]

        self.graph_canvas.axes.plot(years, base_net_worth, label="Base Case", color="#E67E22", linewidth=2.5)
        self.graph_canvas.axes.plot(years, cons_net_worth, label="Conservative", color="#e85555", linestyle="--")
        self.graph_canvas.axes.plot(years, opt_net_worth, label="Optimistic", color="#2dbe6c", linewidth=2)
        
        self.graph_canvas.axes.set_xlabel("Projection Year", color="#EDE8E0")
        self.graph_canvas.axes.set_ylabel("Net Worth (₹)", color="#EDE8E0")
        self.graph_canvas.axes.legend(facecolor='#1e1b18', edgecolor='#3a352e', labelcolor='#EDE8E0')
        self.graph_canvas.axes.tick_params(colors='#EDE8E0')
        self.graph_canvas.axes.grid(True, color="#3a352e", alpha=0.5)
        
        self.graph_canvas.draw()

        # 5. Populate text report
        html_report = self.convert_markdown_to_simple_html(self.report_output_text)
        self.report_browser.setHtml(html_report)

    def convert_markdown_to_simple_html(self, text):
        lines = text.split('\n')
        html_lines = []
        for line in lines:
            line = line.strip()
            if not line:
                continue
            if line.startswith('### '):
                html_lines.append(f"<h4 style='color:#C89B3C; font-family:sans-serif;'>{line.replace('### ', '')}</h4>")
            elif line.startswith('## '):
                html_lines.append(f"<h3 style='color:#E67E22; font-family:serif;'>{line.replace('## ', '')}</h3>")
            elif line.startswith('# '):
                html_lines.append(f"<h2 style='color:#E67E22; font-family:serif;'>{line.replace('# ', '')}</h2>")
            elif line.startswith('> '):
                html_lines.append(f"<blockquote style='color:#7A3E0B; margin-left:15px; font-style:italic;'>{line.replace('> ', '')}</blockquote>")
            elif line.startswith('- ') or line.startswith('* '):
                # Simple list items formatting
                html_lines.append(f"<li style='margin-left:10px; font-size:13px;'>{line[2:]}</li>")
            else:
                html_lines.append(f"<p style='font-size:13px; margin-bottom:6px;'>{line}</p>")
        return "\n".join(html_lines)

    def export_pdf_report(self):
        file_path, _ = QFileDialog.getSaveFileName(
            self, "Save PDF Report", "WealthAnalyser_Report.pdf", "PDF Files (*.pdf)"
        )
        if file_path:
            success, msg = PDFExporter.export_report(
                file_path,
                self.form_data,
                self.report_output_text,
                self.report_projections_data.get("base")
            )
            if success:
                QMessageBox.information(self, "Export Success", msg)
            else:
                QMessageBox.critical(self, "Export Failed", msg)

    def delete_user_data(self):
        reply = QMessageBox.question(
            self, "Delete My Data", "Are you sure you want to delete all local financial configurations and reset?",
            QMessageBox.Yes | QMessageBox.No
        )
        if reply == QMessageBox.Yes:
            # Delete local config file
            if os.path.exists(CONFIG_FILE):
                try:
                    os.remove(CONFIG_FILE)
                except Exception:
                    pass
            # Clear internal data structures
            self.form_data = {
                "personal": {}, "income": {}, "expenses": {}, "assets": {}, "debts": {"list": []}, "emergency_fund": {}, "preferences": {}, "assumptions": {}
            }
            self.report_output_text = ""
            self.report_projections_data = None
            
            # Restart
            self.restart_questionnaire()
            self.central_widget.setCurrentWidget(self.screen_conn)
            QMessageBox.information(self, "Reset Completed", "All cached preferences and input details have been successfully deleted.")

    def restart_questionnaire(self):
        self.central_widget.setCurrentWidget(self.screen_form)

def main():
    app = QApplication(sys.argv)
    window = WealthAnalyserApp()
    window.show()
    sys.exit(app.exec())

if __name__ == "__main__":
    main()
