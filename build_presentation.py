#!/usr/bin/env python3
"""
PDS Logistics Optimization Presentation Generator
Matches the Canva Template formatting, components, typography, and color palette.
Updated: Replaced Project Timeline table with a professional Gantt chart.
"""

import os
import io
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN

# Color Palette matching the Canva design
NAVY_BLUE = RGBColor(34, 60, 108)      # #223C6C
CRIMSON_RED = RGBColor(192, 0, 0)      # #C00000
ACCENT_RED = RGBColor(255, 0, 0)       # #FF0000
FOREST_GREEN = RGBColor(42, 110, 72)   # #2A6E48
TEXT_DARK = RGBColor(45, 45, 45)       # #2D2D2D
TEXT_MUTED = RGBColor(80, 80, 80)      # #505050
BG_WHITE = RGBColor(255, 255, 255)     # #FFFFFF
BG_LIGHT_GRAY = RGBColor(245, 246, 248)# #F5F6F8
GRID_LINE = RGBColor(228, 232, 240)    # #E4E8F0
BAR_SHADOW = RGBColor(210, 215, 225)   # #D2D7E1

FONT_NAME = "Times New Roman"

def set_run_font(run, name=FONT_NAME, size=11, bold=False, italic=False, color=TEXT_DARK):
    run.font.name = name
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.italic = italic
    if color:
        run.font.color.rgb = color

def add_card(slide, left, top, width, height, border_color=NAVY_BLUE, fill_color=BG_WHITE, border_width=1.5):
    """Creates a Canva-style card with rounded rectangle and colored border."""
    card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, left, top, width, height)
    card.fill.solid()
    card.fill.fore_color.rgb = fill_color
    if border_color:
        card.line.color.rgb = border_color
        card.line.width = Pt(border_width)
    else:
        card.line.fill.background()
    tf = card.text_frame
    tf.word_wrap = True
    tf.margin_left = Inches(0.14)
    tf.margin_right = Inches(0.14)
    tf.margin_top = Inches(0.10)
    tf.margin_bottom = Inches(0.10)
    return card

def clear_slide_content(slide):
    """Removes all non-chrome content shapes from a slide."""
    to_remove = []
    for s in slide.shapes:
        if s.shape_type == 13: # Picture banner
            continue
        if s.shape_type == 1: # Auto shape rectangle
            if s.left > Inches(9.5): # right stripe
                continue
            if s.top > Inches(5.20): # bottom stripes
                continue
        if s.has_text_frame and "2025" in s.text_frame.text and s.top > Inches(5.10):
            continue
        to_remove.append(s)
    
    for s in to_remove:
        el = s._element
        el.getparent().remove(el)

def set_slide_title(slide, title_text):
    """Adds standard slide title."""
    title_box = slide.shapes.add_textbox(Inches(0.65), Inches(1.48), Inches(8.5), Inches(0.50))
    tf = title_box.text_frame
    tf.word_wrap = True
    tf.margin_left = Inches(0)
    tf.margin_top = Inches(0)
    p = tf.paragraphs[0]
    p.text = title_text
    set_run_font(p.runs[0], name=FONT_NAME, size=24, bold=True, color=NAVY_BLUE)
    return title_box

def set_slide_number(slide, num_str):
    """Adds slide number in bottom right."""
    num_box = slide.shapes.add_textbox(Inches(8.55), Inches(5.28), Inches(0.60), Inches(0.28))
    tf = num_box.text_frame
    tf.margin_left = Inches(0)
    tf.margin_top = Inches(0)
    p = tf.paragraphs[0]
    p.text = num_str
    p.alignment = PP_ALIGN.RIGHT
    set_run_font(p.runs[0], name=FONT_NAME, size=11, bold=True, color=BG_WHITE)

def copy_chrome_to_slide(dst_slide, banner_bytes):
    """Copies background banner and stripes from template slide to a new slide."""
    dst_slide.shapes.add_picture(io.BytesIO(banner_bytes), 0, 0, Inches(10.0), Inches(1.456))
    
    r_stripe = dst_slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(9.74), Inches(1.33), Inches(0.26), Inches(4.31))
    r_stripe.fill.solid()
    r_stripe.fill.fore_color.rgb = CRIMSON_RED
    r_stripe.line.fill.background()
    
    b_red = dst_slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0.0), Inches(5.289), Inches(2.30), Inches(0.353))
    b_red.fill.solid()
    b_red.fill.fore_color.rgb = ACCENT_RED
    b_red.line.fill.background()
    
    b_navy = dst_slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(2.30), Inches(5.289), Inches(7.44), Inches(0.353))
    b_navy.fill.solid()
    b_navy.fill.fore_color.rgb = NAVY_BLUE
    b_navy.line.fill.background()
    
    yr_box = dst_slide.shapes.add_textbox(Inches(0.28), Inches(5.29), Inches(1.47), Inches(0.30))
    tf = yr_box.text_frame
    p = tf.paragraphs[0]
    p.text = "2025–26"
    set_run_font(p.runs[0], name=FONT_NAME, size=11, bold=False, color=BG_WHITE)

def main():
    template_path = '/Users/anuraj/Downloads/PDS_Logistics_Optimization_Mini_Project_Presentation-2 (1).pptx'
    prs = Presentation(template_path)
    
    banner_bytes = None
    for shp in prs.slides[0].shapes:
        if shp.shape_type == 13: # Picture
            banner_bytes = shp.image.blob
            break
            
    print(f"Loaded template with {len(prs.slides)} slides.")
    
    while len(prs.slides) < 13:
        blank_layout = prs.slide_layouts[6] if len(prs.slide_layouts) > 6 else prs.slide_layouts[0]
        prs.slides.add_slide(blank_layout)
        
    # -------------------------------------------------------------
    # SLIDE 1: TITLE SLIDE
    # -------------------------------------------------------------
    s1 = prs.slides[0]
    for shp in s1.shapes:
        if shp.has_text_frame:
            txt = shp.text_frame.text
            if "S.Y. Mini Project" in txt or "PDS Logistics" in txt:
                shp.top = Inches(1.48)
                shp.height = Inches(1.15)
                tf = shp.text_frame
                tf.clear()
                p1 = tf.paragraphs[0]
                p1.text = "S.Y. Mini Project Presentation"
                p1.alignment = PP_ALIGN.CENTER
                set_run_font(p1.runs[0], size=22, bold=True, color=NAVY_BLUE)
                
                p2 = tf.add_paragraph()
                p2.text = "“PDS Logistics Optimization & Decision Support System”"
                p2.alignment = PP_ALIGN.CENTER
                p2.space_before = Pt(4)
                set_run_font(p2.runs[0], size=26, bold=True, color=CRIMSON_RED)
                
            elif "Domain:" in txt:
                shp.top = Inches(2.65)
                shp.height = Inches(0.28)
                tf = shp.text_frame
                p = tf.paragraphs[0]
                p.alignment = PP_ALIGN.CENTER
                set_run_font(p.runs[0], size=11, bold=False, italic=True, color=TEXT_MUTED)
                
            elif "Guide:" in txt or "Group No:" in txt:
                shp.top = Inches(2.98)
                shp.height = Inches(0.60)
                tf = shp.text_frame
                tf.clear()
                p1 = tf.paragraphs[0]
                p1.text = "Guide: ____________________"
                p1.alignment = PP_ALIGN.CENTER
                set_run_font(p1.runs[0], size=13.5, bold=True, color=TEXT_DARK)
                
                p2 = tf.add_paragraph()
                p2.text = "Group No: __________"
                p2.alignment = PP_ALIGN.CENTER
                p2.space_before = Pt(2)
                set_run_font(p2.runs[0], size=13.5, bold=True, color=TEXT_DARK)

            elif "Anuraj Kharbadkar" in txt or "Kartik Shah" in txt or "Team Members" in txt:
                shp.top = Inches(3.68)
                shp.height = Inches(0.95)
                tf = shp.text_frame
                tf.clear()
                p1 = tf.paragraphs[0]
                p1.text = "Team Members:"
                p1.alignment = PP_ALIGN.CENTER
                set_run_font(p1.runs[0], size=12.5, bold=True, color=NAVY_BLUE)
                
                members = [
                    "Anuraj Kharbadkar — Roll No. 73",
                    "Kartik Shah — Roll No. 72",
                    "Name — Roll No. ___"
                ]
                for m in members:
                    pm = tf.add_paragraph()
                    pm.text = m
                    pm.alignment = PP_ALIGN.CENTER
                    pm.space_before = Pt(1.5)
                    set_run_font(pm.runs[0], size=12, bold=False, color=TEXT_DARK)
                    
            elif "Department of AI&DS" in txt:
                shp.top = Inches(4.72)
                shp.height = Inches(0.35)
                tf = shp.text_frame
                p = tf.paragraphs[0]
                p.alignment = PP_ALIGN.CENTER
                set_run_font(p.runs[0], size=11, bold=True, color=TEXT_DARK)

    # -------------------------------------------------------------
    # SLIDE 2: CONTENTS
    # -------------------------------------------------------------
    s2 = prs.slides[1]
    clear_slide_content(s2)
    set_slide_title(s2, "Contents")
    set_slide_number(s2, "2")
    
    contents_data = [
        ("1", "Introduction"),
        ("2", "Problem Statement"),
        ("3", "Project Objectives"),
        ("4", "Literature Review & Research Gap"),
        ("5", "Proposed Methodology"),
        ("6", "System Architecture"),
        ("7", "Algorithms & Optimization Model"),
        ("8", "Tools, Technologies & Resources"),
        ("9", "Expected Outcomes & Deliverables"),
        ("10", "Project Timeline (Gantt Chart)"),
        ("11", "References")
    ]
    
    t_shape = s2.shapes.add_table(12, 2, Inches(1.20), Inches(2.05), Inches(7.50), Inches(3.05))
    table = t_shape.table
    table.columns[0].width = Inches(1.10)
    table.columns[1].width = Inches(6.40)
    
    cell_sr = table.cell(0, 0)
    cell_sr.fill.solid()
    cell_sr.fill.fore_color.rgb = NAVY_BLUE
    cell_sr.text = "Sr. No."
    p = cell_sr.text_frame.paragraphs[0]
    p.alignment = PP_ALIGN.CENTER
    set_run_font(p.runs[0], size=12, bold=True, color=BG_WHITE)
    
    cell_ct = table.cell(0, 1)
    cell_ct.fill.solid()
    cell_ct.fill.fore_color.rgb = NAVY_BLUE
    cell_ct.text = "Content"
    p = cell_ct.text_frame.paragraphs[0]
    p.alignment = PP_ALIGN.LEFT
    set_run_font(p.runs[0], size=12, bold=True, color=BG_WHITE)
    
    for row_idx, (sr, text) in enumerate(contents_data, start=1):
        c0 = table.cell(row_idx, 0)
        c0.text = sr
        c0.fill.solid()
        c0.fill.fore_color.rgb = BG_LIGHT_GRAY if row_idx % 2 == 1 else BG_WHITE
        p = c0.text_frame.paragraphs[0]
        p.alignment = PP_ALIGN.CENTER
        set_run_font(p.runs[0], size=11, bold=True, color=NAVY_BLUE)
        
        c1 = table.cell(row_idx, 1)
        c1.text = text
        c1.fill.solid()
        c1.fill.fore_color.rgb = BG_LIGHT_GRAY if row_idx % 2 == 1 else BG_WHITE
        p = c1.text_frame.paragraphs[0]
        p.alignment = PP_ALIGN.LEFT
        set_run_font(p.runs[0], size=11, bold=False, color=TEXT_DARK)

    # -------------------------------------------------------------
    # SLIDE 3: INTRODUCTION
    # -------------------------------------------------------------
    s3 = prs.slides[2]
    clear_slide_content(s3)
    set_slide_title(s3, "Introduction")
    set_slide_number(s3, "3")
    
    c_pds = add_card(s3, Inches(0.65), Inches(2.05), Inches(4.15), Inches(1.80), border_color=NAVY_BLUE)
    tf = c_pds.text_frame
    p = tf.paragraphs[0]
    p.text = "Public Distribution System (PDS)"
    set_run_font(p.runs[0], size=14, bold=True, color=NAVY_BLUE)
    
    p = tf.add_paragraph()
    p.text = "The Public Distribution System (PDS) involves the vital movement of essential food grains from supply and procurement locations through intermediate warehouses and distribution centres to regions where they are required by citizens."
    p.space_before = Pt(4)
    set_run_font(p.runs[0], size=11, bold=False, color=TEXT_DARK)
    
    c_chal = add_card(s3, Inches(4.95), Inches(2.05), Inches(4.35), Inches(1.80), border_color=CRIMSON_RED)
    tf = c_chal.text_frame
    p = tf.paragraphs[0]
    p.text = "Logistics Challenge"
    set_run_font(p.runs[0], size=14, bold=True, color=CRIMSON_RED)
    
    chal_bullets = [
        "Available grain supply at different procurement locations",
        "Regional demand across diverse consuming centres",
        "Warehouse storage and route transit capacities",
        "Transportation distances and per-unit transit costs",
        "Availability of feasible and operational routes"
    ]
    for b in chal_bullets:
        p = tf.add_paragraph()
        p.text = "• " + b
        p.space_before = Pt(2)
        set_run_font(p.runs[0], size=10.5, bold=False, color=TEXT_DARK)
        
    c_foc = add_card(s3, Inches(0.65), Inches(3.95), Inches(8.65), Inches(1.15), border_color=FOREST_GREEN)
    tf = c_foc.text_frame
    p = tf.paragraphs[0]
    p.text = "Project Focus & Network Flow Model"
    set_run_font(p.runs[0], size=13, bold=True, color=FOREST_GREEN)
    
    p = tf.add_paragraph()
    p.text = "Our project models this logistics network as a directed weighted graph and applies network-flow optimization to compute an efficient, cost-minimized distribution plan."
    p.space_before = Pt(2)
    set_run_font(p.runs[0], size=11, bold=False, color=TEXT_DARK)
    
    flow_steps = ["Supply", "Warehouse", "Distribution Centre", "Demand"]
    b_x = Inches(1.10)
    for i, step in enumerate(flow_steps):
        st_box = s3.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, b_x, Inches(4.65), Inches(1.50), Inches(0.35))
        st_box.fill.solid()
        st_box.fill.fore_color.rgb = NAVY_BLUE if i % 2 == 0 else CRIMSON_RED
        st_box.line.fill.background()
        tf_s = st_box.text_frame
        p_s = tf_s.paragraphs[0]
        p_s.text = step
        p_s.alignment = PP_ALIGN.CENTER
        set_run_font(p_s.runs[0], size=10, bold=True, color=BG_WHITE)
        
        b_x += Inches(1.55)
        if i < len(flow_steps) - 1:
            arr = s3.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, b_x, Inches(4.74), Inches(0.25), Inches(0.18))
            arr.fill.solid()
            arr.fill.fore_color.rgb = FOREST_GREEN
            arr.line.fill.background()
            b_x += Inches(0.35)

    # -------------------------------------------------------------
    # SLIDE 4: PROBLEM STATEMENT
    # -------------------------------------------------------------
    s4 = prs.slides[3]
    clear_slide_content(s4)
    set_slide_title(s4, "Problem Statement")
    set_slide_number(s4, "4")
    
    c_ex = add_card(s4, Inches(0.65), Inches(2.05), Inches(4.25), Inches(3.05), border_color=CRIMSON_RED)
    tf = c_ex.text_frame
    p = tf.paragraphs[0]
    p.text = "Existing Logistics Challenge"
    set_run_font(p.runs[0], size=14, bold=True, color=CRIMSON_RED)
    
    p = tf.add_paragraph()
    p.text = "In a multi-location distribution network, manually deciding which route should carry how much grain becomes increasingly complex and error-prone as locations and routes multiply."
    p.space_before = Pt(4)
    set_run_font(p.runs[0], size=11, bold=False, color=TEXT_DARK)
    
    p = tf.add_paragraph()
    p.text = "A simple nearest-route or manual heuristic allocation strategy may:"
    p.space_before = Pt(6)
    set_run_font(p.runs[0], size=11, bold=True, color=TEXT_DARK)
    
    issues = [
        "Substantially increase total transportation costs",
        "Overload certain critical transportation routes beyond capacity",
        "Underutilize viable alternative warehouse routes",
        "Fail to satisfy critical regional grain demand in deficit areas"
    ]
    for issue in issues:
        p = tf.add_paragraph()
        p.text = "• " + issue
        p.space_before = Pt(3)
        set_run_font(p.runs[0], size=10.5, bold=False, color=TEXT_DARK)
        
    c_sol = add_card(s4, Inches(5.05), Inches(2.05), Inches(4.25), Inches(3.05), border_color=NAVY_BLUE)
    tf = c_sol.text_frame
    p = tf.paragraphs[0]
    p.text = "Proposed Computational Solution"
    set_run_font(p.runs[0], size=14, bold=True, color=NAVY_BLUE)
    
    p = tf.add_paragraph()
    p.text = "Given System Inputs:"
    p.space_before = Pt(4)
    set_run_font(p.runs[0], size=11, bold=True, color=NAVY_BLUE)
    
    p = tf.add_paragraph()
    p.text = "Supply + Demand + Route Capacity + Transportation Cost"
    p.space_before = Pt(2)
    set_run_font(p.runs[0], size=10.5, bold=True, color=CRIMSON_RED)
    
    p = tf.add_paragraph()
    p.text = "Core Optimization Question:"
    p.space_before = Pt(8)
    set_run_font(p.runs[0], size=11, bold=True, color=NAVY_BLUE)
    
    p = tf.add_paragraph()
    p.text = "“How much grain should be transported through each route while strictly satisfying network constraints and minimizing total transportation cost?”"
    p.space_before = Pt(3)
    set_run_font(p.runs[0], size=11, bold=True, italic=True, color=NAVY_BLUE)
    
    p = tf.add_paragraph()
    p.text = "Explicit Shortage Reporting:"
    p.space_before = Pt(8)
    set_run_font(p.runs[0], size=11, bold=True, color=FOREST_GREEN)
    
    p = tf.add_paragraph()
    p.text = "If available supply or route capacity is insufficient, the system explicitly identifies and reports unmet demand rather than assuming unrealistic fulfillment."
    p.space_before = Pt(2)
    set_run_font(p.runs[0], size=10.5, bold=False, color=TEXT_DARK)

    # -------------------------------------------------------------
    # SLIDE 5: PROJECT OBJECTIVES
    # -------------------------------------------------------------
    s5 = prs.slides[4]
    clear_slide_content(s5)
    set_slide_title(s5, "Project Objectives")
    set_slide_number(s5, "5")
    
    c_prim = add_card(s5, Inches(0.65), Inches(2.05), Inches(8.65), Inches(0.95), border_color=NAVY_BLUE)
    tf = c_prim.text_frame
    p = tf.paragraphs[0]
    p.text = "Primary Objective"
    set_run_font(p.runs[0], size=13, bold=True, color=NAVY_BLUE)
    
    p = tf.add_paragraph()
    p.text = "To develop a Java-based decision-support system that uses graph algorithms and network-flow optimization to generate an efficient, cost-minimized PDS-style food-grain distribution plan."
    p.space_before = Pt(2)
    set_run_font(p.runs[0], size=11.5, bold=False, color=TEXT_DARK)
    
    c_obj1 = add_card(s5, Inches(0.65), Inches(3.10), Inches(4.25), Inches(2.00), border_color=CRIMSON_RED)
    tf = c_obj1.text_frame
    p = tf.paragraphs[0]
    p.text = "Graph & Algorithmic Objectives"
    set_run_font(p.runs[0], size=13, bold=True, color=CRIMSON_RED)
    
    objs_left = [
        "1. Represent the logistics network using a weighted directed graph.",
        "2. Store graph connections efficiently using an adjacency-list data structure.",
        "3. Implement Min-Cost Max-Flow as the core optimization algorithm.",
        "4. Use Dijkstra's Algorithm and Priority Queue for least-cost path calculations."
    ]
    for o in objs_left:
        p = tf.add_paragraph()
        p.text = o
        p.space_before = Pt(3)
        set_run_font(p.runs[0], size=10.5, bold=False, color=TEXT_DARK)
        
    c_obj2 = add_card(s5, Inches(5.05), Inches(3.10), Inches(4.25), Inches(2.00), border_color=FOREST_GREEN)
    tf = c_obj2.text_frame
    p = tf.paragraphs[0]
    p.text = "System & Decision Support Objectives"
    set_run_font(p.runs[0], size=13, bold=True, color=FOREST_GREEN)
    
    objs_right = [
        "5. Consider supply, demand, route capacity and transportation cost constraints.",
        "6. Generate route-wise grain allocation and compute total transportation cost.",
        "7. Identify and display unmet demand when complete fulfillment is not possible.",
        "8. Provide a JavaFX interface for visualization and interactive what-if analysis."
    ]
    for o in objs_right:
        p = tf.add_paragraph()
        p.text = o
        p.space_before = Pt(3)
        set_run_font(p.runs[0], size=10.5, bold=False, color=TEXT_DARK)

    # -------------------------------------------------------------
    # SLIDE 6: LITERATURE REVIEW & RESEARCH GAP
    # -------------------------------------------------------------
    s6 = prs.slides[5]
    clear_slide_content(s6)
    set_slide_title(s6, "Literature Review & Research Gap")
    set_slide_number(s6, "6")
    
    lit_cards = [
        ("Network Flow Algorithms", NAVY_BLUE, "Ahuja, Magnanti and Orlin provide the theoretical foundation for network-flow problems, including minimum-cost flow and capacity-constrained networks."),
        ("Algorithm Design", CRIMSON_RED, "Classical algorithms literature provides the graph representation, shortest-path and priority-queue techniques required for implementing the optimization engine."),
        ("PDS Domain Context", FOREST_GREEN, "Government PDS resources provide the real-world operational context of food-grain distribution, supply nodes and regional demand across states.")
    ]
    for idx, (title, color, desc) in enumerate(lit_cards):
        x = Inches(0.65 + idx * 2.95)
        card = add_card(s6, x, Inches(2.05), Inches(2.75), Inches(1.55), border_color=color)
        tf = card.text_frame
        p = tf.paragraphs[0]
        p.text = title
        set_run_font(p.runs[0], size=12.5, bold=True, color=color)
        
        p = tf.add_paragraph()
        p.text = desc
        p.space_before = Pt(3)
        set_run_font(p.runs[0], size=10.5, bold=False, color=TEXT_DARK)
        
    c_gap = add_card(s6, Inches(0.65), Inches(3.70), Inches(8.65), Inches(1.40), border_color=NAVY_BLUE)
    tf = c_gap.text_frame
    p = tf.paragraphs[0]
    p.text = "Research Gap & Academic Prototype Focus"
    set_run_font(p.runs[0], size=13, bold=True, color=NAVY_BLUE)
    
    p = tf.add_paragraph()
    p.text = "The project uniquely combines these established concepts into a single educational decision-support prototype that allows users to:"
    p.space_before = Pt(2)
    set_run_font(p.runs[0], size=11, bold=False, color=TEXT_DARK)
    
    gap_bullets = "• View the logistics network  • Apply optimization algorithms  • Observe route-wise allocation  • Identify shortages  • Perform what-if scenarios"
    p = tf.add_paragraph()
    p.text = gap_bullets
    p.space_before = Pt(2)
    set_run_font(p.runs[0], size=10.5, bold=True, color=CRIMSON_RED)
    
    p = tf.add_paragraph()
    p.text = "Important Distinction: The project uses controlled simulated PDS-style data, not live government allocation data."
    p.space_before = Pt(3)
    set_run_font(p.runs[0], size=10.5, bold=False, italic=True, color=TEXT_MUTED)

    # -------------------------------------------------------------
    # SLIDE 7: PROPOSED METHODOLOGY
    # -------------------------------------------------------------
    s7 = prs.slides[6]
    clear_slide_content(s7)
    set_slide_title(s7, "Proposed Methodology")
    set_slide_number(s7, "7")
    
    steps_meta = [
        ("Step 1: Input Data", NAVY_BLUE),
        ("Step 2: Graph Builder", CRIMSON_RED),
        ("Step 3: Optimization", FOREST_GREEN),
        ("Step 4: Result Analysis", NAVY_BLUE)
    ]
    cur_x = Inches(0.65)
    for i, (st_name, col) in enumerate(steps_meta):
        b = s7.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, cur_x, Inches(2.05), Inches(1.85), Inches(0.40))
        b.fill.solid()
        b.fill.fore_color.rgb = col
        b.line.fill.background()
        tf = b.text_frame
        p = tf.paragraphs[0]
        p.text = st_name
        p.alignment = PP_ALIGN.CENTER
        set_run_font(p.runs[0], size=10.5, bold=True, color=BG_WHITE)
        
        cur_x += Inches(1.90)
        if i < 3:
            arr = s7.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, cur_x, Inches(2.15), Inches(0.30), Inches(0.20))
            arr.fill.solid()
            arr.fill.fore_color.rgb = CRIMSON_RED
            arr.line.fill.background()
            cur_x += Inches(0.36)
            
    cards_detail = [
        ("Step 1 — Input Data", NAVY_BLUE, [
            "The system receives:",
            "• Available grain stock",
            "• Regional demand targets",
            "• Warehouses & DC nodes",
            "• Available transport routes",
            "• Route carrying capacities",
            "• Unit transportation costs"
        ]),
        ("Step 2 — Graph Construction", CRIMSON_RED, [
            "Constructs capacitated graph:",
            "• Nodes: Supply, warehouses, distribution centres, demand",
            "• Edges: Transportation routes",
            "• Capacity: Max flow limit",
            "• Cost: Transit cost per unit",
            "• Efficient Adjacency List"
        ]),
        ("Step 3 — Optimization", FOREST_GREEN, [
            "Min-Cost Max-Flow Engine:",
            "• Computes optimal flow paths",
            "• Augments flow along least-cost residual paths (Dijkstra)",
            "• Honors capacity constraints",
            "• Minimizes overall expense"
        ]),
        ("Step 4 — Result Analysis", NAVY_BLUE, [
            "Produces decision metrics:",
            "• Route-wise flow allocation",
            "• Total transported quantity",
            "• Total network transit cost",
            "• Regional demand fulfillment",
            "• Explicit unmet demand alert"
        ])
    ]
    
    for i, (title, color, lines) in enumerate(cards_detail):
        x = Inches(0.65 + i * 2.22)
        c = add_card(s7, x, Inches(2.55), Inches(2.08), Inches(2.50), border_color=color)
        tf = c.text_frame
        p = tf.paragraphs[0]
        p.text = title
        set_run_font(p.runs[0], size=11, bold=True, color=color)
        
        for line in lines:
            p = tf.add_paragraph()
            p.text = line
            p.space_before = Pt(2)
            set_run_font(p.runs[0], size=9.5, bold=False, color=TEXT_DARK)

    # -------------------------------------------------------------
    # SLIDE 8: SYSTEM ARCHITECTURE
    # -------------------------------------------------------------
    s8 = prs.slides[7]
    clear_slide_content(s8)
    set_slide_title(s8, "System Architecture")
    set_slide_number(s8, "8")
    
    layers = [
        ("1. Presentation Layer — JavaFX", NAVY_BLUE, "Provides user interface for entering logistics information, interactive network graph rendering, executing optimization runs, and visualizing what-if scenario outcomes."),
        ("2. Application Layer — Java", CRIMSON_RED, "Handles input validation, business logic orchestration, scenario state management, and coordinates data flow between UI, persistence, and the algorithmic engine."),
        ("3. Optimization Layer — Core DSA", FOREST_GREEN, "Houses pure data structure and algorithm implementations: Weighted Directed Graph, Adjacency List, Dijkstra's Algorithm, Priority Queue, and Min-Cost Max-Flow engine."),
        ("4. Data Layer — MySQL + JDBC", NAVY_BLUE, "Provides relational persistence via MySQL: Stores Locations, Warehouses, Transportation Routes, Inventory Stock, Regional Demand, and Optimization Run Records via JDBC.")
    ]
    
    y = Inches(2.05)
    for i, (title, color, desc) in enumerate(layers):
        c = add_card(s8, Inches(0.65), y, Inches(8.65), Inches(0.68), border_color=color)
        tf = c.text_frame
        p = tf.paragraphs[0]
        p.text = title
        set_run_font(p.runs[0], size=12, bold=True, color=color)
        
        p = tf.add_paragraph()
        p.text = desc
        p.space_before = Pt(2)
        set_run_font(p.runs[0], size=10, bold=False, color=TEXT_DARK)
        
        y += Inches(0.72)
        if i < 3:
            arr = s8.shapes.add_shape(MSO_SHAPE.DOWN_ARROW, Inches(4.85), y - Inches(0.04), Inches(0.25), Inches(0.08))
            arr.fill.solid()
            arr.fill.fore_color.rgb = CRIMSON_RED
            arr.line.fill.background()

    # -------------------------------------------------------------
    # SLIDE 9: ALGORITHMS & OPTIMIZATION MODEL
    # -------------------------------------------------------------
    s9 = prs.slides[8]
    clear_slide_content(s9)
    set_slide_title(s9, "Algorithms & Optimization Model")
    set_slide_number(s9, "9")
    
    top_models = [
        ("Graph Representation", NAVY_BLUE, [
            "• Logistics network modeled as a directed graph",
            "• Stored via Adjacency List for O(V+E) traversal",
            "• Edge structure: Source → Destination",
            "• Edge weights: Capacity & Unit Cost"
        ]),
        ("Dijkstra's Algorithm", CRIMSON_RED, [
            "• Implemented with binary Priority Queue",
            "• Efficiently finds least-cost augmenting paths",
            "• Operates on residual edge costs",
            "• Guaranteed shortest/cheapest path selection"
        ]),
        ("Min-Cost Max-Flow", FOREST_GREEN, [
            "• Core multi-commodity optimization engine",
            "• Repeatedly augments flow along least-cost paths",
            "• Continues until demand is satisfied or capacity bound",
            "• Strict constraint adherence without over-allocation"
        ])
    ]
    for i, (title, color, items) in enumerate(top_models):
        x = Inches(0.65 + i * 2.95)
        c = add_card(s9, x, Inches(2.05), Inches(2.75), Inches(1.70), border_color=color)
        tf = c.text_frame
        p = tf.paragraphs[0]
        p.text = title
        set_run_font(p.runs[0], size=12.5, bold=True, color=color)
        for item in items:
            p = tf.add_paragraph()
            p.text = item
            p.space_before = Pt(2)
            set_run_font(p.runs[0], size=10, bold=False, color=TEXT_DARK)
            
    c_obj = add_card(s9, Inches(0.65), Inches(3.85), Inches(4.25), Inches(1.25), border_color=NAVY_BLUE)
    tf = c_obj.text_frame
    p = tf.paragraphs[0]
    p.text = "Mathematical Objective Function"
    set_run_font(p.runs[0], size=12.5, bold=True, color=NAVY_BLUE)
    
    p = tf.add_paragraph()
    p.text = "Minimize Total Transportation Cost:"
    p.space_before = Pt(2)
    set_run_font(p.runs[0], size=11, bold=False, color=TEXT_DARK)
    
    p = tf.add_paragraph()
    p.text = "Minimize  Z =  Σ (Transported Quantity_ij  ×  Cost per Unit_ij)"
    p.space_before = Pt(3)
    set_run_font(p.runs[0], size=11.5, bold=True, color=CRIMSON_RED)
    
    c_con = add_card(s9, Inches(5.05), Inches(3.85), Inches(4.25), Inches(1.25), border_color=CRIMSON_RED)
    tf = c_con.text_frame
    p = tf.paragraphs[0]
    p.text = "Network Flow Constraints"
    set_run_font(p.runs[0], size=12.5, bold=True, color=CRIMSON_RED)
    
    constraints = [
        "• Supply Constraint: Total outbound flow ≤ Available supply",
        "• Demand Constraint: Total inbound flow ≤ Destination demand",
        "• Capacity Constraint: Flow on route (u,v) ≤ Route capacity",
        "• Route Validity: Flow only permitted along active/connected edges"
    ]
    for con in constraints:
        p = tf.add_paragraph()
        p.text = con
        p.space_before = Pt(1.5)
        set_run_font(p.runs[0], size=10, bold=False, color=TEXT_DARK)

    # -------------------------------------------------------------
    # SLIDE 10: TOOLS, TECHNOLOGIES & RESOURCES
    # -------------------------------------------------------------
    s10 = prs.slides[9]
    clear_slide_content(s10)
    set_slide_title(s10, "Tools, Technologies & Resources")
    set_slide_number(s10, "10")
    
    tools_grid = [
        ("Programming Language", "Java 21", "Used for application logic and custom DSA implementation without external graph black boxes.", NAVY_BLUE),
        ("GUI Framework", "JavaFX", "Used to build responsive desktop UI and render interactive network visualization.", CRIMSON_RED),
        ("Database", "MySQL", "Persists locations, warehouses, routes, stock, demand, and optimization runs.", FOREST_GREEN),
        ("Connectivity", "JDBC", "Provides reliable, low-overhead database connectivity between Java and MySQL.", NAVY_BLUE),
        ("Development Tools", "JDK 21 • IntelliJ / Eclipse", "Maven build automation, modular dependency management, and Git version control.", CRIMSON_RED),
        ("Algorithms & DSA", "Graphs • Dijkstra • Min-Cost Flow", "Adjacency List, Priority Queue, augmenting flow paths, and constraint checks.", FOREST_GREEN)
    ]
    
    for idx, (category, name, desc, col) in enumerate(tools_grid):
        col_idx = idx % 3
        row_idx = idx // 3
        x = Inches(0.65 + col_idx * 2.95)
        y = Inches(2.05 + row_idx * 1.25)
        c = add_card(s10, x, y, Inches(2.75), Inches(1.15), border_color=col)
        tf = c.text_frame
        p = tf.paragraphs[0]
        p.text = category
        set_run_font(p.runs[0], size=11, bold=True, color=col)
        
        p = tf.add_paragraph()
        p.text = name
        p.space_before = Pt(1)
        set_run_font(p.runs[0], size=11, bold=True, color=TEXT_DARK)
        
        p = tf.add_paragraph()
        p.text = desc
        p.space_before = Pt(2)
        set_run_font(p.runs[0], size=9.5, bold=False, color=TEXT_MUTED)
        
    ds_banner = add_card(s10, Inches(0.65), Inches(4.65), Inches(8.65), Inches(0.45), border_color=NAVY_BLUE, fill_color=BG_LIGHT_GRAY)
    tf = ds_banner.text_frame
    p = tf.paragraphs[0]
    p.text = "Dataset: Controlled and simulated PDS-style logistics data designed for academic development, testing, and algorithmic validation."
    p.alignment = PP_ALIGN.CENTER
    set_run_font(p.runs[0], size=10.5, bold=True, color=NAVY_BLUE)

    # -------------------------------------------------------------
    # SLIDE 11: EXPECTED OUTCOMES & DELIVERABLES
    # -------------------------------------------------------------
    s11 = prs.slides[10]
    clear_slide_content(s11)
    set_slide_title(s11, "Expected Outcomes & Deliverables")
    set_slide_number(s11, "11")
    
    outcomes = [
        ("Expected System", NAVY_BLUE, [
            "• Functional JavaFX desktop application",
            "• Accepts dynamic logistics data (nodes, routes, costs, capacities)",
            "• Computes and visualizes optimal grain allocation plan",
            "• Clear tabular and visual graph outputs"
        ]),
        ("Optimization Results", CRIMSON_RED, [
            "• Route-wise food-grain allocation breakdown",
            "• Total quantity transported across network",
            "• Total minimized transportation expense",
            "• Clear demand fulfillment status and explicit unmet demand"
        ]),
        ("Decision Support Features", FOREST_GREEN, [
            "• Interactive what-if scenario analysis:",
            "  - Simulating sudden procurement supply reduction",
            "  - Simulating regional demand surges",
            "  - Disabling congested/damaged routes with live re-run"
        ]),
        ("Deliverables", NAVY_BLUE, [
            "• Clean Java & JavaFX source codebase",
            "• MySQL database schema and sample data scripts",
            "• Tested benchmark PDS network datasets",
            "• Comprehensive project report and demonstration slides"
        ])
    ]
    
    for idx, (title, col, bullets) in enumerate(outcomes):
        col_idx = idx % 2
        row_idx = idx // 2
        x = Inches(0.65 + col_idx * 4.40)
        y = Inches(2.05 + row_idx * 1.50)
        c = add_card(s11, x, y, Inches(4.25), Inches(1.40), border_color=col)
        tf = c.text_frame
        p = tf.paragraphs[0]
        p.text = title
        set_run_font(p.runs[0], size=13, bold=True, color=col)
        for b in bullets:
            p = tf.add_paragraph()
            p.text = b
            p.space_before = Pt(2)
            set_run_font(p.runs[0], size=10, bold=False, color=TEXT_DARK)

    # -------------------------------------------------------------
    # SLIDE 12: PROJECT TIMELINE (GANTT CHART)
    # -------------------------------------------------------------
    s12 = prs.slides[11]
    clear_slide_content(s12)
    set_slide_title(s12, "Project Timeline — Gantt Chart")
    set_slide_number(s12, "12")
    
    # Outer Container Card
    c_gantt = add_card(s12, Inches(0.65), Inches(2.00), Inches(8.75), Inches(3.18), border_color=NAVY_BLUE, fill_color=BG_WHITE)
    
    # Coordinates for the Gantt Grid
    left_label_x = Inches(0.72)
    left_label_w = Inches(3.40)
    timeline_x = Inches(4.18)
    total_weeks = 14
    week_w = Inches(0.365) # 14 * 0.365 = 5.11 inches
    header_y = Inches(2.08)
    header_h = Inches(0.28)
    
    # 1. Header: Left Title Box
    h_lbl = s12.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, left_label_x, header_y, left_label_w, header_h)
    h_lbl.fill.solid()
    h_lbl.fill.fore_color.rgb = NAVY_BLUE
    h_lbl.line.fill.background()
    tf = h_lbl.text_frame
    tf.margin_left = Inches(0.08)
    p = tf.paragraphs[0]
    p.text = "Project Phases & Deliverables"
    set_run_font(p.runs[0], size=10.5, bold=True, color=BG_WHITE)
    
    # 2. Header: Week columns (W1 to W14)
    for w in range(1, total_weeks + 1):
        wx = timeline_x + (w - 1) * week_w
        w_box = s12.shapes.add_shape(MSO_SHAPE.RECTANGLE, wx, header_y, week_w - Inches(0.01), header_h)
        w_box.fill.solid()
        w_box.fill.fore_color.rgb = NAVY_BLUE if w % 2 == 1 else RGBColor(28, 48, 88)
        w_box.line.fill.background()
        tf = w_box.text_frame
        p = tf.paragraphs[0]
        p.text = f"W{w}"
        p.alignment = PP_ALIGN.CENTER
        set_run_font(p.runs[0], size=9, bold=True, color=BG_WHITE)
        
    # Vertical grid background lines across rows
    grid_top = Inches(2.38)
    grid_h = Inches(2.72)
    for w in range(total_weeks + 1):
        gx = timeline_x + w * week_w
        vline = s12.shapes.add_shape(MSO_SHAPE.RECTANGLE, gx - Inches(0.005), grid_top, Inches(0.01), grid_h)
        vline.fill.solid()
        vline.fill.fore_color.rgb = GRID_LINE
        vline.line.fill.background()
        
    # 3. Gantt Rows data: (Phase, Activity, Start_Week, End_Week, Color)
    # Start and End weeks are 1-indexed (1 to 14)
    gantt_phases = [
        ("Phase 1", "Literature survey, problem synopsis", 1, 2, NAVY_BLUE),
        ("Phase 2", "Requirements, DB model & graph design", 3, 4, CRIMSON_RED),
        ("Phase 3", "Graph & Min-Cost Max-Flow engine", 5, 7, FOREST_GREEN),
        ("Phase 4", "MySQL/JDBC & JavaFX UI integration", 8, 9, NAVY_BLUE),
        ("Phase 5", "Testing, visualization & scenarios", 10, 11, CRIMSON_RED),
        ("Phase 6", "Results, documentation & presentation", 12, 13, FOREST_GREEN),
        ("Phase 7", "Final review & viva preparation", 14, 14, CRIMSON_RED)
    ]
    
    row_y_start = Inches(2.40)
    row_h = Inches(0.35)
    row_gap = Inches(0.04)
    
    for idx, (phase, activity, start_w, end_w, bar_color) in enumerate(gantt_phases):
        ry = row_y_start + idx * (row_h + row_gap)
        
        # Row subtle background stripe
        row_bg = s12.shapes.add_shape(MSO_SHAPE.RECTANGLE, left_label_x, ry, Inches(8.58), row_h)
        row_bg.fill.solid()
        row_bg.fill.fore_color.rgb = BG_LIGHT_GRAY if idx % 2 == 1 else BG_WHITE
        row_bg.line.fill.background()
        
        # Left label text box
        lbl_box = s12.shapes.add_textbox(left_label_x + Inches(0.05), ry - Inches(0.02), left_label_w - Inches(0.10), row_h)
        tf = lbl_box.text_frame
        tf.word_wrap = True
        tf.margin_left = Inches(0)
        tf.margin_top = Inches(0.04)
        p = tf.paragraphs[0]
        
        # Phase tag run
        r1 = p.add_run()
        r1.text = f"{phase}: "
        set_run_font(r1, size=9.5, bold=True, color=bar_color)
        
        # Activity description run
        r2 = p.add_run()
        r2.text = activity
        set_run_font(r2, size=9, bold=False, color=TEXT_DARK)
        
        # Gantt Bar Shape
        bar_x = timeline_x + (start_w - 1) * week_w + Inches(0.02)
        span_weeks = (end_w - start_w + 1)
        bar_w = span_weeks * week_w - Inches(0.04)
        bar_h = Inches(0.25)
        bar_top = ry + Inches(0.05)
        
        bar = s12.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, bar_x, bar_top, bar_w, bar_h)
        bar.fill.solid()
        bar.fill.fore_color.rgb = bar_color
        bar.line.fill.background()
        
        # Text inside or above bar
        tf_b = bar.text_frame
        tf_b.margin_left = Inches(0.02)
        tf_b.margin_right = Inches(0.02)
        tf_b.margin_top = Inches(0.02)
        p_b = tf_b.paragraphs[0]
        p_b.text = f"W{start_w}–W{end_w}" if start_w != end_w else f"W{start_w}"
        p_b.alignment = PP_ALIGN.CENTER
        set_run_font(p_b.runs[0], size=8.5, bold=True, color=BG_WHITE)

    # -------------------------------------------------------------
    # SLIDE 13: REFERENCES
    # -------------------------------------------------------------
    s13 = prs.slides[12]
    for shp in list(s13.shapes):
        el = shp._element
        el.getparent().remove(el)
        
    copy_chrome_to_slide(s13, banner_bytes)
    set_slide_title(s13, "References")
    set_slide_number(s13, "13")
    
    c_ref = add_card(s13, Inches(0.65), Inches(2.05), Inches(8.65), Inches(2.20), border_color=NAVY_BLUE)
    tf = c_ref.text_frame
    p = tf.paragraphs[0]
    p.text = "Academic & Technical References"
    set_run_font(p.runs[0], size=13, bold=True, color=NAVY_BLUE)
    
    refs = [
        "1. R. K. Ahuja, T. L. Magnanti and J. B. Orlin, Network Flows: Theory, Algorithms, and Applications, Prentice Hall, 1993.",
        "2. T. H. Cormen, C. E. Leiserson, R. L. Rivest, and C. Stein, Introduction to Algorithms, 4th Edition, MIT Press, 2022.",
        "3. Ministry of Consumer Affairs, Food & Public Distribution, Government of India — Public Distribution System operational resources.",
        "4. Oracle Corporation, Java SE 21 & OpenJFX (JavaFX) Official Documentation.",
        "5. Oracle Corporation, MySQL 8.0 Reference Manual."
    ]
    for ref in refs:
        p = tf.add_paragraph()
        p.text = ref
        p.space_before = Pt(4)
        set_run_font(p.runs[0], size=10.5, bold=False, color=TEXT_DARK)
        
    c_ty = add_card(s13, Inches(0.65), Inches(4.35), Inches(8.65), Inches(0.75), border_color=CRIMSON_RED, fill_color=BG_LIGHT_GRAY)
    tf = c_ty.text_frame
    p = tf.paragraphs[0]
    p.text = "Thank You!"
    p.alignment = PP_ALIGN.CENTER
    set_run_font(p.runs[0], size=16, bold=True, color=CRIMSON_RED)
    
    p = tf.add_paragraph()
    p.text = "Questions & Feedback Welcome"
    p.alignment = PP_ALIGN.CENTER
    p.space_before = Pt(2)
    set_run_font(p.runs[0], size=12, bold=True, color=NAVY_BLUE)

    # Save to Downloads and workspace
    out_downloads = '/Users/anuraj/Downloads/PDS_Logistics_Optimization_Presentation_New.pptx'
    out_workspace = '/Users/anuraj/Documents/LAB2/PDS_Logistics_Optimization_Presentation_New.pptx'
    
    prs.save(out_downloads)
    prs.save(out_workspace)
    print("Regenerated presentation with Gantt chart on Slide 12 successfully.")

if __name__ == '__main__':
    main()
