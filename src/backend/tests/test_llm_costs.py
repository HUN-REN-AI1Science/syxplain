"""Token usage and cost of a run (llm_costs.summarize) and of several runs added up."""

from types import SimpleNamespace

from backend.infrastructure.monitoring.llm_costs import (
    WEB_SEARCHES_KEY,
    add_up_usage,
    summarize,
    usage_totals,
)


def _tracker(usage_data: dict) -> SimpleNamespace:
    return SimpleNamespace(usage_data=usage_data)


def test_usage_totals_of_one_run():
    summary = summarize(
        _tracker(
            {
                "openai/gpt-5.5": [
                    {
                        "prompt_tokens": 1000,
                        "prompt_tokens_details": {"cached_tokens": 400},
                        "completion_tokens": 300,
                        "completion_tokens_details": {"reasoning_tokens": 100},
                    },
                    {"input_tokens": 500, "output_tokens": 50},  # Responses API shape
                    {WEB_SEARCHES_KEY: 3},  # counted per LM call, not a call itself
                ],
                "local/unknown-model": [{"prompt_tokens": 70, "completion_tokens": 7}],
            }
        )
    )
    totals = usage_totals(summary)

    assert totals["calls"] == 3
    assert totals["input_tokens"] == 1570 and totals["cached_input_tokens"] == 400
    assert totals["output_tokens"] == 357 and totals["reasoning_tokens"] == 100
    assert totals["total_tokens"] == 1927
    assert totals["web_search_calls"] == 3
    # Tokens of an unpriced model are counted; it adds no cost
    assert totals["unpriced_models"] == ["local/unknown-model"]
    assert totals["by_model"]["local/unknown-model"]["cost_usd"] == 0
    assert totals["cost_usd"] == summary["total_cost_usd"] > 0
    assert totals["by_model"]["openai/gpt-5.5"]["calls"] == 2


def test_usage_of_several_runs_adds_up_stored_costs():
    def run(model: str, tokens: int, cost: float) -> dict:
        row = {"calls": 2, "input_tokens": tokens, "output_tokens": 10, "cost_usd": cost}
        return {"models": {model: row}, "total_cost_usd": cost, "unpriced_models": []}

    report = add_up_usage(
        [run("openai/gpt-5.5", 100, 0.1), run("openai/gpt-5.5", 200, 0.2), run("x/y", 5, 0.0)]
        + [None]  # a run without usage
    )
    assert report["calls"] == 6 and report["input_tokens"] == 305
    assert report["total_tokens"] == 335 and report["cost_usd"] == 0.3
    assert report["by_model"]["openai/gpt-5.5"]["input_tokens"] == 300
    assert report["by_model"]["openai/gpt-5.5"]["cost_usd"] == 0.3
    assert report["by_model"]["x/y"]["reasoning_tokens"] == 0  # missing counts are zero


def test_no_usage():
    assert usage_totals(None) is None and usage_totals({}) is None
    empty = add_up_usage([])
    assert empty["total_tokens"] == 0 and empty["cost_usd"] == 0 and empty["by_model"] == {}
