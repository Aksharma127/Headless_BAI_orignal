"""Predict the seventh click using the first six in held-out synthetic visits."""
from collections import Counter
from statistics import fmean
from backend.ranking import DEFAULT, fit, preferences, rank, sessions


def evaluate():
    train, test = [], []
    for i, visit in enumerate(sessions()):
        (test if i % 5 == 0 else train).append(visit)
    model = fit([preferences(row) for row in train])
    counts = Counter(section for row in train for section in row)
    popular = sorted(DEFAULT, key=counts.get, reverse=True) + ["footer"]
    scores = {"Original": [], "Popular first": [], "Clicks only": [], "Clicks + K-means": []}
    for row in test:
        if len(row) < 7:
            continue
        history, target = row[:6], row[6]
        scores["Original"].append([*DEFAULT, "footer"].index(target) + 1)
        scores["Popular first"].append(popular.index(target) + 1)
        for label, centers in [("Clicks only", []), ("Clicks + K-means", model)]:
            order = rank(history, centers)["layout_order"]
            scores[label].append(order.index(target) + 1)
    print(f"{len(train)} training visits, {len(scores['Original'])} test visits")
    print("Method               First place     Mean position (lower is better)")
    for name, ranks in scores.items():
        print(f"{name:<20} {ranks.count(1) / len(ranks):>9.1%}     {fmean(ranks):>6.2f}")


if __name__ == "__main__":
    evaluate()
