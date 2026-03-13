/** @contract */
public class ComplexDAO {
    /** @type {address} */
    private String admin;
    
    /** @type {uint256} */
    private int totalProposals;
    
    /** @type {mapping(uint256 => bool)} */
    private HashMap<Integer, Boolean> executed;

    /** @type {uint256[]} */
    private ArrayList<Integer> scores;

    public ComplexDAO() {
        this.admin = "msg.sender";
        this.totalProposals = 0;
    }

    public void propose() {
        if (this.admin == "msg.sender") {
            this.totalProposals = this.totalProposals + 1;
        }
    }

    public void execute(int id) {
        if (id < this.totalProposals) {
            this.executed.put(id, Boolean.TRUE);
        }
    }

    public int getScore(int id) {
        if (id < this.scores.size()) {
            return this.scores.get(id);
        }
        return 0;
    }
}
