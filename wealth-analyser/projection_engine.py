class ProjectionEngine:
    @staticmethod
    def calculate_projection(data, scenario="base"):
        """
        Calculate a 20-year financial projection locally.
        Useful as a fallback or client-side calculation engine.
        Returns a list of dictionaries, one for each year of projection.
        """
        # Parse inputs with safe fallbacks
        try:
            current_age = int(data.get("personal", {}).get("current_age", 30))
        except ValueError:
            current_age = 30
            
        try:
            retirement_age = int(data.get("personal", {}).get("retirement_age", 60))
        except ValueError:
            retirement_age = 60

        # Assumptions
        assumptions = data.get("assumptions", {})
        try:
            inflation_rate = float(assumptions.get("inflation_rate", 5.0)) / 100.0
        except ValueError:
            inflation_rate = 0.05

        try:
            salary_growth = float(assumptions.get("salary_growth", 5.0)) / 100.0
        except ValueError:
            salary_growth = 0.05

        try:
            expense_growth = float(assumptions.get("expense_growth", 5.0)) / 100.0
        except ValueError:
            expense_growth = 0.05

        # Investment Returns based on scenario and risk preference
        risk = data.get("preferences", {}).get("risk_preference", "moderate").lower()
        if risk == "conservative":
            base_return = 0.06
        elif risk == "aggressive":
            base_return = 0.10
        else:
            base_return = 0.08  # Moderate default

        # Adjust return based on scenario
        if scenario == "conservative":
            return_rate = base_return - 0.03
            salary_growth_adj = salary_growth - 0.02
            expense_growth_adj = expense_growth + 0.01
        elif scenario == "optimistic":
            return_rate = base_return + 0.02
            salary_growth_adj = salary_growth + 0.02
            expense_growth_adj = expense_growth - 0.01
        else: # base
            return_rate = base_return
            salary_growth_adj = salary_growth
            expense_growth_adj = expense_growth

        # Financial starting points
        income_data = data.get("income", {})
        try:
            monthly_take_home = float(income_data.get("monthly_take_home", 0))
        except ValueError:
            monthly_take_home = 0
            
        try:
            additional_income = float(income_data.get("additional_income", 0))
        except ValueError:
            additional_income = 0
            
        annual_income = (monthly_take_home + additional_income) * 12

        expenses_data = data.get("expenses", {})
        try:
            total_monthly_expenses = float(expenses_data.get("total_monthly_expenses", 0))
        except ValueError:
            total_monthly_expenses = 0
        annual_expenses = total_monthly_expenses * 12

        # Assets
        assets_data = data.get("assets", {})
        try:
            cash = float(assets_data.get("cash", 0))
            bank_savings = float(assets_data.get("bank_savings", 0))
            stocks = float(assets_data.get("stocks", 0))
            mutual_funds = float(assets_data.get("mutual_funds", 0))
            etfs = float(assets_data.get("etfs", 0))
            retirement = float(assets_data.get("retirement_accounts", 0))
            real_estate = float(assets_data.get("real_estate", 0))
            gold = float(assets_data.get("gold", 0))
            other_assets = float(assets_data.get("other_investments", 0))
        except ValueError:
            cash = bank_savings = stocks = mutual_funds = etfs = retirement = real_estate = gold = other_assets = 0

        liquid_portfolio = cash + bank_savings + stocks + mutual_funds + etfs + retirement + other_assets
        illiquid_assets = real_estate + gold

        # Debt list
        debts = data.get("debts", {}).get("list", [])
        debt_items = []
        for d in debts:
            try:
                debt_items.append({
                    "outstanding": float(d.get("outstanding", 0)),
                    "rate": float(d.get("rate", 0)) / 100.0,
                    "emi": float(d.get("emi", 0)),
                    "months": int(d.get("remaining_duration", 0))
                })
            except (ValueError, TypeError):
                pass

        projection = []
        current_portfolio = liquid_portfolio
        current_illiquid = illiquid_assets

        for year in range(1, 21):
            age = current_age + year
            is_retired = age >= retirement_age

            # Calculate income
            if is_retired:
                # Post retirement, salary stops. We assume pension or 10% of last salary
                year_income = annual_income * 0.10
            else:
                year_income = annual_income * ((1 + salary_growth_adj) ** year)

            # Calculate expenses
            year_expenses = annual_expenses * ((1 + expense_growth_adj) ** year)

            # Debt service & reduction
            total_debt_remaining = 0
            annual_debt_payments = 0
            
            for d in debt_items:
                if d["months"] > 0:
                    months_this_year = min(12, d["months"])
                    annual_debt_payments += d["emi"] * months_this_year
                    d["months"] -= months_this_year
                    # Simple amortization simulation
                    interest_accrued = d["outstanding"] * d["rate"]
                    outstanding_paid = (d["emi"] * months_this_year) - interest_accrued
                    d["outstanding"] = max(0.0, d["outstanding"] - outstanding_paid)
                total_debt_remaining += d["outstanding"]

            # Savings
            year_savings = year_income - year_expenses - annual_debt_payments

            # Portfolio growth
            portfolio_growth = current_portfolio * return_rate
            current_portfolio = current_portfolio + portfolio_growth + year_savings
            if current_portfolio < 0:
                # Debt indexation or liquid cash drain
                current_portfolio = 0.0

            # Illiquid asset appreciation (conservatively appreciates at inflation rate)
            current_illiquid = current_illiquid * (1 + inflation_rate)

            total_assets = current_portfolio + current_illiquid
            net_worth = total_assets - total_debt_remaining

            projection.append({
                "year": year,
                "age": age,
                "income": int(year_income),
                "expenses": int(year_expenses),
                "savings": int(year_savings),
                "investments": int(current_portfolio),
                "debt": int(total_debt_remaining),
                "net_worth": int(net_worth)
            })

        return projection

    @classmethod
    def get_full_analysis(cls, data):
        """
        Generate complete local projections for all 3 scenarios.
        """
        return {
            "conservative": cls.calculate_projection(data, "conservative"),
            "base": cls.calculate_projection(data, "base"),
            "optimistic": cls.calculate_projection(data, "optimistic")
        }

    @staticmethod
    def get_local_health_scorecard(data):
        """
        Returns a simplified local health scorecard.
        """
        try:
            monthly_take_home = float(data.get("income", {}).get("monthly_take_home", 0))
            total_monthly_expenses = float(data.get("expenses", {}).get("total_monthly_expenses", 0))
            total_debt = float(data.get("debts", {}).get("total_outstanding_debt", 0))
            emergency_fund = float(data.get("emergency_fund", {}).get("current_emergency_fund", 0))
        except ValueError:
            monthly_take_home = total_monthly_expenses = total_debt = emergency_fund = 0

        surplus = monthly_take_home - total_monthly_expenses
        savings_rate = (surplus / monthly_take_home * 100) if monthly_take_home > 0 else 0

        # Cash Flow Status
        if surplus > 0:
            cash_flow = "Healthy"
        elif surplus == 0:
            cash_flow = "Developing"
        else:
            cash_flow = "Needs Attention"

        # Savings Status
        if savings_rate >= 20:
            savings = "Healthy"
        elif savings_rate >= 10:
            savings = "Developing"
        else:
            savings = "Needs Attention"

        # Debt Status
        if total_debt == 0:
            debt_status = "Healthy"
        elif total_debt < monthly_take_home * 12:
            debt_status = "Developing"
        else:
            debt_status = "Needs Attention"

        # Emergency Fund Status
        essential_expenses = total_monthly_expenses * 0.7  # Estimate essential expenses
        coverage = emergency_fund / essential_expenses if essential_expenses > 0 else 0
        if coverage >= 6:
            ef_status = "Healthy"
        elif coverage >= 3:
            ef_status = "Developing"
        else:
            ef_status = "Needs Attention"

        # Overall Status
        statuses = [cash_flow, savings, debt_status, ef_status]
        healthy_count = statuses.count("Healthy")
        needs_attn_count = statuses.count("Needs Attention")

        if healthy_count >= 3 and needs_attn_count == 0:
            overall = "Healthy"
        elif needs_attn_count >= 2:
            overall = "Needs Attention"
        else:
            overall = "Developing"

        return {
            "cash_flow": cash_flow,
            "savings": savings,
            "debt": debt_status,
            "emergency_fund": ef_status,
            "investments": "Developing",
            "retirement": "Developing",
            "overall": overall
        }
